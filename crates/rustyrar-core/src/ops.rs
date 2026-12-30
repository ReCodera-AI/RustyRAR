use std::path::{Path, PathBuf};

use crate::detect::{archive_folder_stem, detect_format};
use crate::formats::{rar_fmt, sevenz_fmt, tar_fmt, zip_fmt, zip_utf8, zstd_fmt};
use crate::model::{
    ArchiveFormat, ArchiveListing, CompressionLevel, CreateOptions, ExtractOptions, ExtractTarget,
    NameEncoding, OperationSummary, PreviewContent, TestSummary,
};
use crate::progress::{CancelToken, ProgressTracker};
use crate::volume::resolve_volume_set;
use crate::zone_mark::ZoneMark;
use crate::RustyRarError;

/// Inspect an archive's contents without extracting it to disk.
pub fn list_archive(
    archive_path: &Path,
    password: Option<&str>,
) -> Result<ArchiveListing, RustyRarError> {
    list_archive_with(archive_path, password, NameEncoding::Auto)
}

/// Like [`list_archive`], with a chosen encoding for ZIP names that are not marked as UTF-8.
pub fn list_archive_with(
    archive_path: &Path,
    password: Option<&str>,
    encoding: NameEncoding,
) -> Result<ArchiveListing, RustyRarError> {
    let format = detect_format(archive_path)?;
    match format {
        ArchiveFormat::Zip => zip_fmt::list_zip(archive_path, password, encoding),
        ArchiveFormat::SevenZ => sevenz_fmt::list_7z(archive_path, password),
        ArchiveFormat::Rar => rar_fmt::list_rar(archive_path, password),
        ArchiveFormat::Tar | ArchiveFormat::TarGz | ArchiveFormat::TarZst | ArchiveFormat::Gz => {
            tar_fmt::list_tar(archive_path, format)
        }
        ArchiveFormat::Zst => zstd_fmt::list_zst(archive_path),
    }
}

/// Returns the compression ratio if the listing looks like a zip bomb.
pub fn zip_bomb_ratio(listing: &ArchiveListing) -> Option<u64> {
    let archive_size = listing.archive_size.max(1);
    let ratio = listing.total_uncompressed / archive_size;
    if ratio >= 100 && listing.total_uncompressed >= 100 * 1024 * 1024 {
        Some(ratio)
    } else {
        None
    }
}


/// Resolve the effective output directory for `ExtractTarget`.
pub fn resolve_extract_destination(archive_path: &Path, target: &ExtractTarget) -> PathBuf {
    let parent = archive_path
        .parent()
        .filter(|p| !p.as_os_str().is_empty())
        .unwrap_or_else(|| Path::new("."));
    match target {
        ExtractTarget::Here => parent.to_path_buf(),
        ExtractTarget::ToFolder => parent.join(archive_folder_stem(archive_path)),
        ExtractTarget::Custom(path) => path.clone(),
    }
}

/// BandiZip-style smart extraction target:
/// - If the archive contains only one top-level item (a single folder or a single file),
///   extract directly beside the archive (`Here`) to avoid double-nested folders.
/// - Otherwise extract into a dedicated subfolder named after the archive (`ToFolder`).
pub fn smart_extract_target(listing: &ArchiveListing) -> ExtractTarget {
    let mut top = std::collections::HashSet::new();
    for entry in &listing.entries {
        let clean = entry.path.trim_start_matches(['/', '\\']);
        if let Some(first) = clean.split(['/', '\\']).find(|s| !s.is_empty()) {
            top.insert(first.to_owned());
            if top.len() > 1 {
                return ExtractTarget::ToFolder;
            }
        }
    }
    if top.len() == 1 {
        ExtractTarget::Here
    } else {
        ExtractTarget::ToFolder
    }
}

/// Each format wraps the reader and writer errors in its own way, so a cancelled operation is
/// reported as `Cancelled` here, for all of them.
fn cancelled_or<T>(
    result: Result<T, RustyRarError>,
    cancel: &CancelToken,
) -> Result<T, RustyRarError> {
    match result {
        Err(_) if cancel.is_cancelled() => Err(RustyRarError::Cancelled),
        other => other,
    }
}

/// Extract an archive (full or selected entries) with Zip-Slip protection, progress tracking,
/// and cooperative cancellation.
pub fn extract_archive(
    opts: &ExtractOptions,
    threads: usize,
    tracker: &ProgressTracker,
    cancel: &CancelToken,
) -> Result<OperationSummary, RustyRarError> {
    let format = detect_format(&opts.archive_path)?;
    let dest_dir = resolve_extract_destination(&opts.archive_path, &opts.target);
    let pw = opts.password.as_deref().filter(|s| !s.is_empty());
    let mark = resolve_volume_set(&opts.archive_path)
        .map(|set| ZoneMark::of_archive(&set.volumes))
        .unwrap_or_default();

    let result = match format {
        ArchiveFormat::Zip => zip_fmt::extract_zip(
            &opts.archive_path,
            &dest_dir,
            pw,
            &opts.selected_entries,
            opts.overwrite,
            opts.name_encoding,
            &mark,
            threads,
            tracker,
            cancel,
        ),
        ArchiveFormat::SevenZ => sevenz_fmt::extract_7z(
            &opts.archive_path,
            &dest_dir,
            pw,
            &opts.selected_entries,
            opts.overwrite,
            &mark,
            tracker,
            cancel,
        ),
        ArchiveFormat::Rar => rar_fmt::extract_rar(
            &opts.archive_path,
            &dest_dir,
            pw,
            &opts.selected_entries,
            opts.overwrite,
            &mark,
            tracker,
            cancel,
        ),
        ArchiveFormat::Tar | ArchiveFormat::TarGz | ArchiveFormat::TarZst | ArchiveFormat::Gz => {
            tar_fmt::extract_tar(
                &opts.archive_path,
                &dest_dir,
                format,
                &opts.selected_entries,
                opts.overwrite,
                &mark,
                tracker,
                cancel,
            )
        }
        ArchiveFormat::Zst => zstd_fmt::extract_zst(
            &opts.archive_path,
            &dest_dir,
            opts.overwrite,
            &mark,
            tracker,
            cancel,
        ),
    };
    tracker.set_unmarked_files(mark.missed());
    let mut summary = cancelled_or(result, cancel)?;
    summary.unmarked_files = tracker.unmarked_files();
    Ok(summary)
}

/// Create an archive (`.zip`, `.7z`, `.tar`, `.tar.gz`, `.tar.zst`, `.gz`, `.zst`) with optional
/// compression levels, multi-threading, and AES-256 encryption (`.zip` / `.7z`).
pub fn create_archive(
    opts: &CreateOptions,
    tracker: &ProgressTracker,
    cancel: &CancelToken,
) -> Result<OperationSummary, RustyRarError> {
    if !opts.format.supports_create() {
        return Err(RustyRarError::UnsupportedFormat(format!(
            "creating {} archives is not supported (RAR is extract-only)",
            opts.format.label()
        )));
    }
    let pw = opts.password.as_deref().filter(|s| !s.is_empty());
    if pw.is_some() && !opts.format.supports_encryption() {
        return Err(RustyRarError::InvalidInput(format!(
            "{} format does not support AES-256 encryption; choose ZIP or 7Z",
            opts.format.label()
        )));
    }

    let result = match opts.format {
        ArchiveFormat::Zip => zip_fmt::create_zip(
            &opts.inputs,
            &opts.output_path,
            opts.level,
            pw,
            opts.threads,
            opts.volume_size,
            tracker,
            cancel,
        ),
        ArchiveFormat::SevenZ => sevenz_fmt::create_7z(
            &opts.inputs,
            &opts.output_path,
            opts.level,
            pw,
            opts.volume_size,
            tracker,
            cancel,
        ),
        ArchiveFormat::Tar | ArchiveFormat::TarGz | ArchiveFormat::Gz => tar_fmt::create_tar_or_gz(
            &opts.inputs,
            &opts.output_path,
            opts.format,
            opts.level,
            opts.volume_size,
            tracker,
            cancel,
        ),
        ArchiveFormat::Zst | ArchiveFormat::TarZst => zstd_fmt::create_zst(
            &opts.inputs,
            &opts.output_path,
            opts.format,
            opts.level,
            opts.threads,
            opts.volume_size,
            tracker,
            cancel,
        ),
        ArchiveFormat::Rar => Err(RustyRarError::UnsupportedFormat(
            "creating RAR archives is not supported".to_owned(),
        )),
    };
    cancelled_or(result, cancel)
}

/// Save a copy of a ZIP archive with every entry name stored as UTF-8. The data is not recompressed.
/// An existing file at `output` is replaced only with `overwrite`.
pub fn save_with_utf8_names(
    archive_path: &Path,
    output: &Path,
    encoding: NameEncoding,
    overwrite: bool,
    tracker: &ProgressTracker,
    cancel: &CancelToken,
) -> Result<OperationSummary, RustyRarError> {
    let format = detect_format(archive_path)?;
    if format != ArchiveFormat::Zip {
        return Err(RustyRarError::UnsupportedFormat(format!(
            "changing the names of {} archives is not supported",
            format.label()
        )));
    }
    let result = zip_utf8::save_zip_with_utf8_names(archive_path, output, encoding, overwrite, tracker, cancel);
    cancelled_or(result, cancel)
}

/// Add files/folders to an existing ZIP or 7Z archive (WinRAR-style "add to archive").
///
/// RAR is extract-only and the tar/zst family has no safe append path, so only `.zip` and `.7z`
/// are accepted. The archive is rebuilt into a temporary file (existing entries are extracted to
/// a staging dir, then re-compressed together with the new inputs) and swapped over the original
/// only on success; on any error or cancellation the original is left untouched.
pub fn add_entries_to_archive(
    archive_path: &Path,
    inputs: &[PathBuf],
    level: CompressionLevel,
    tracker: &ProgressTracker,
    cancel: &CancelToken,
) -> Result<OperationSummary, RustyRarError> {
    cancel.check()?;
    let format = detect_format(archive_path)?;
    if !matches!(format, ArchiveFormat::Zip | ArchiveFormat::SevenZ) {
        return Err(RustyRarError::UnsupportedFormat(format!(
            "adding entries is only supported for ZIP and 7Z ({} archives cannot be modified)",
            format.label()
        )));
    }

    let listing = list_archive(archive_path, None)?;
    if listing.has_encrypted_entries {
        return Err(RustyRarError::InvalidInput(
            "cannot add entries to an encrypted archive".to_owned(),
        ));
    }
    if listing.volume_count > 1 {
        return Err(RustyRarError::UnsupportedFormat(
            "cannot add entries to a split (multi-volume) archive".to_owned(),
        ));
    }

    let staging = tempfile::Builder::new()
        .prefix("rustyrar-add-")
        .tempdir()
        .map_err(|e| RustyRarError::Other(format!("failed to create staging dir: {e}")))?;
    let extract_opts = ExtractOptions {
        archive_path: archive_path.to_path_buf(),
        target: ExtractTarget::Custom(staging.path().to_path_buf()),
        password: None,
        selected_entries: Vec::new(),
        overwrite: true,
        name_encoding: NameEncoding::Utf8,
    };
    extract_archive(
        &extract_opts,
        0,
        &ProgressTracker::noop("add-stage"),
        &CancelToken::new(),
    )?;

    let mut rebuild_inputs: Vec<PathBuf> = Vec::new();
    for entry in std::fs::read_dir(staging.path())? {
        rebuild_inputs.push(entry?.path());
    }
    rebuild_inputs.extend(inputs.iter().cloned());

    let parent = archive_path
        .parent()
        .filter(|p| !p.as_os_str().is_empty())
        .unwrap_or_else(|| Path::new("."));
    let stem = archive_path
        .file_name()
        .and_then(|s| s.to_str())
        .unwrap_or("archive");
    let tmp_out = parent.join(format!(".{stem}.rustyrar-tmp-{}", std::process::id()));

    let result = match format {
        ArchiveFormat::Zip => zip_fmt::create_zip(
            &rebuild_inputs,
            &tmp_out,
            level,
            None,
            0,
            None,
            tracker,
            cancel,
        ),
        ArchiveFormat::SevenZ => sevenz_fmt::create_7z(
            &rebuild_inputs,
            &tmp_out,
            level,
            None,
            None,
            tracker,
            cancel,
        ),
        _ => Err(RustyRarError::UnsupportedFormat(
            "unreachable format in add_entries_to_archive".to_owned(),
        )),
    };

    match result {
        Ok(summary) => {
            std::fs::rename(&tmp_out, archive_path)?;
            Ok(OperationSummary {
                output_path: archive_path.to_path_buf(),
                format: summary.format,
                files_processed: summary.files_processed,
                bytes_processed: summary.bytes_processed,
                elapsed_ms: summary.elapsed_ms,
                average_speed_mb_s: summary.average_speed_mb_s,
                volume_count: 1,
                unmarked_files: 0,
            })
        }
        Err(err) => {
            let _ = std::fs::remove_file(&tmp_out);
            Err(err)
        }
    }
}

/// Verify archive readability, path safety, and decompression checksums without writing files.
pub fn test_archive(
    archive_path: &Path,
    password: Option<&str>,
    tracker: &ProgressTracker,
    cancel: &CancelToken,
) -> Result<TestSummary, RustyRarError> {
    let format = detect_format(archive_path)?;
    let pw = password.filter(|s| !s.is_empty());
    let result = match format {
        ArchiveFormat::Zip => zip_fmt::test_zip(archive_path, pw, tracker, cancel),
        ArchiveFormat::SevenZ => sevenz_fmt::test_7z(archive_path, pw, tracker, cancel),
        ArchiveFormat::Rar => rar_fmt::test_rar(archive_path, pw, tracker, cancel),
        ArchiveFormat::Tar | ArchiveFormat::TarGz | ArchiveFormat::TarZst | ArchiveFormat::Gz => {
            tar_fmt::test_tar(archive_path, format, tracker, cancel)
        }
        ArchiveFormat::Zst => zstd_fmt::test_zst(archive_path, tracker, cancel),
    };
    cancelled_or(result, cancel)
}

/// Read an archive entry into memory (bounded to preview caps) for in-app text/code/image preview.
pub fn preview_entry(
    archive_path: &Path,
    entry_path: &str,
    password: Option<&str>,
) -> Result<PreviewContent, RustyRarError> {
    preview_entry_with(archive_path, entry_path, password, NameEncoding::Auto)
}

/// Like [`preview_entry`], for a path from a listing made with a chosen name encoding.
pub fn preview_entry_with(
    archive_path: &Path,
    entry_path: &str,
    password: Option<&str>,
    encoding: NameEncoding,
) -> Result<PreviewContent, RustyRarError> {
    let format = detect_format(archive_path)?;
    let pw = password.filter(|s| !s.is_empty());
    match format {
        ArchiveFormat::Zip => zip_fmt::preview_zip(archive_path, entry_path, pw, encoding),
        ArchiveFormat::SevenZ => sevenz_fmt::preview_7z(archive_path, entry_path, pw),
        ArchiveFormat::Rar => rar_fmt::preview_rar(archive_path, entry_path, pw),
        ArchiveFormat::Tar | ArchiveFormat::TarGz | ArchiveFormat::TarZst | ArchiveFormat::Gz => {
            tar_fmt::preview_tar_or_gz(archive_path, format, entry_path)
        }
        ArchiveFormat::Zst => zstd_fmt::preview_zst(archive_path, entry_path),
    }
}

#[cfg(test)]
mod zip_bomb_tests {
    use super::zip_bomb_ratio;
    use crate::model::{ArchiveFormat, ArchiveListing};
    use std::path::PathBuf;

    fn listing(archive_size: u64, total_uncompressed: u64) -> ArchiveListing {
        ArchiveListing {
            archive_path: PathBuf::from("test.zip"),
            format: ArchiveFormat::Zip,
            format_label: "ZIP".into(),
            archive_size,
            volume_count: 1,
            total_uncompressed,
            total_compressed: archive_size,
            entry_count: 1,
            folder_count: 0,
            has_encrypted_entries: false,
            name_encoding: None,
            entries: Vec::new(),
        }
    }

    #[test]
    fn below_ratio_returns_none() {
        assert!(zip_bomb_ratio(&listing(2 * 1024 * 1024, 100 * 1024 * 1024)).is_none());
    }

    #[test]
    fn below_size_returns_none() {
        assert!(zip_bomb_ratio(&listing(1024 * 1024, 100 * 1024 * 1024 / 2)).is_none());
    }

    #[test]
    fn bomb_returns_ratio() {
        assert_eq!(zip_bomb_ratio(&listing(1024 * 1024, 200 * 1024 * 1024)), Some(200));
    }
}
