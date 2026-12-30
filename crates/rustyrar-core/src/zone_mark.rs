//! Passes the "downloaded from the internet" mark of an archive on to the files it contains.
//!
//! Windows keeps this mark (Mark of the Web) in an alternate data stream named
//! `Zone.Identifier`. SmartScreen and Office Protected View depend on it, so a file that loses it
//! while it is extracted opens without the warning.

use std::fs::File;
use std::io;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

/// The mark to put on every extracted file. Empty when the archive has none.
#[derive(Debug, Default)]
pub struct ZoneMark {
    zone: Option<u8>,
    missed: Mutex<Vec<PathBuf>>,
}

impl ZoneMark {
    /// Reads the mark of an archive. For a split archive one marked volume is enough.
    pub fn of_archive(volumes: &[PathBuf]) -> Self {
        Self {
            zone: volumes.iter().filter_map(|path| read_zone(path)).max(),
            ..Default::default()
        }
    }

    /// Creates an extracted file. It gets the mark before its content, so a cancelled extraction
    /// leaves no unmarked file behind.
    pub fn create_file(&self, path: &Path) -> io::Result<File> {
        let file = File::create(path)?;
        self.apply(path);
        Ok(file)
    }

    /// Puts the mark on an existing file. FAT and some network drives cannot store it. That is no
    /// reason to refuse the file, but the user must know, so these files are remembered.
    pub fn apply(&self, path: &Path) {
        if self.zone.is_some_and(|zone| write_zone(path, zone).is_err()) {
            if let Ok(mut missed) = self.missed.lock() {
                missed.push(path.to_path_buf());
            }
        }
    }

    /// Number of files on the disk that should have the mark but could not get it. Files that were
    /// removed again after an error or a cancel do not count.
    pub fn missed(&self) -> u64 {
        self.missed.lock().map_or(0, |missed| missed.iter().filter(|path| path.exists()).count() as u64)
    }
}

/// Internet (3) and restricted (4) are the zones that Windows warns about.
#[cfg(any(windows, test))]
fn parse_zone(stream: &[u8]) -> Option<u8> {
    let text = String::from_utf8_lossy(stream);
    let id = text.lines().find_map(|line| {
        let (key, value) = line.split_once('=')?;
        key.trim().eq_ignore_ascii_case("ZoneId").then(|| value.trim().parse::<u8>().ok())?
    });
    match id {
        Some(0..=2) => None,
        Some(4) => Some(4),
        // The stream is there but not readable: keep the warning.
        _ => Some(3),
    }
}

#[cfg(windows)]
fn stream_path(path: &Path) -> io::Result<PathBuf> {
    // An absolute path, because "a:Zone.Identifier" would mean drive A.
    let mut name = std::path::absolute(path)?.into_os_string();
    name.push(":Zone.Identifier");
    Ok(name.into())
}

#[cfg(windows)]
fn read_zone(path: &Path) -> Option<u8> {
    use std::io::Read;
    let mut stream = Vec::new();
    File::open(stream_path(path).ok()?)
        .ok()?
        .take(64 * 1024)
        .read_to_end(&mut stream)
        .ok()?;
    parse_zone(&stream)
}

/// Only the zone is written. The download address in the original mark can be private.
#[cfg(windows)]
fn write_zone(path: &Path, zone: u8) -> io::Result<()> {
    std::fs::write(stream_path(path)?, format!("[ZoneTransfer]\r\nZoneId={zone}\r\n"))
}

#[cfg(not(windows))]
fn read_zone(_path: &Path) -> Option<u8> {
    None
}

#[cfg(not(windows))]
fn write_zone(_path: &Path, _zone: u8) -> io::Result<()> {
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[cfg(windows)]
    #[test]
    fn files_that_cannot_store_the_mark_are_counted() {
        use std::os::windows::fs::OpenOptionsExt;
        let dir = tempfile::TempDir::new().unwrap();
        let mark = ZoneMark { zone: Some(3), ..Default::default() };
        mark.create_file(&dir.path().join("a.txt")).unwrap();
        assert_eq!(mark.missed(), 0);

        // Another program that has the stream open keeps us from writing it.
        let path = dir.path().join("b.txt");
        std::fs::write(&path, "old").unwrap();
        let stream = stream_path(&path).unwrap();
        std::fs::write(&stream, "old").unwrap();
        let open = std::fs::OpenOptions::new().read(true).share_mode(0).open(&stream).unwrap();
        mark.create_file(&path).unwrap();
        assert_eq!(mark.missed(), 1);
        drop(open);
        std::fs::remove_file(&path).unwrap();
        assert_eq!(mark.missed(), 0, "a removed file needs no warning");
    }

    #[test]
    fn only_untrusted_zones_are_passed_on() {
        assert_eq!(parse_zone(b"[ZoneTransfer]\r\nZoneId=3\r\nHostUrl=https://a.test/?q=1\r\n"), Some(3));
        assert_eq!(parse_zone(b"[ZoneTransfer]\nzoneid = 4\n"), Some(4));
        assert_eq!(parse_zone(b"[ZoneTransfer]\r\nZoneId=0\r\n"), None);
        assert_eq!(parse_zone(b"[ZoneTransfer]\r\nZoneId=2\r\n"), None);
        assert_eq!(parse_zone(b"damaged"), Some(3));
        assert_eq!(parse_zone(b"[ZoneTransfer]\r\nZoneId=x\r\n"), Some(3));
    }
}
