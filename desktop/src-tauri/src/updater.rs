use serde::Serialize;
use std::path::PathBuf;

const REPO_API_LATEST: &str = "https://api.github.com/repos/ReCodera-AI/RustyRAR/releases/latest";
const ALLOWED_DOWNLOAD_PREFIX: &str = "https://github.com/ReCodera-AI/RustyRAR/";
pub const APP_BUILD: &str = "26123002";

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateInfo {
    pub current_version: String,
    pub latest_version: String,
    pub update_available: bool,
    pub release_url: String,
    pub notes: String,
    pub installer_url: Option<String>,
    pub installer_name: Option<String>,
    pub installer_size: Option<u64>,
    pub installer_digest: Option<String>,
}

pub fn current_version() -> &'static str {
    env!("CARGO_PKG_VERSION")
}

fn parse_semver(raw: &str) -> Option<(u64, u64, u64)> {
    let trimmed = raw.trim().trim_start_matches('v').trim_start_matches('V');
    let core = trimmed.split(['-', '+']).next()?;
    let mut parts = core.split('.');
    let major = parts.next()?.parse().ok()?;
    let minor = parts.next().unwrap_or("0").parse().ok()?;
    let patch = parts.next().unwrap_or("0").parse().ok()?;
    Some((major, minor, patch))
}

fn is_newer(latest: &str, current: &str) -> bool {
    match (parse_semver(latest), parse_semver(current)) {
        (Some(l), Some(c)) => l > c,
        _ => false,
    }
}

fn parse_https_url(url: &str) -> Result<(String, u16, String), String> {
    let rest = url
        .strip_prefix("https://")
        .ok_or_else(|| "only HTTPS URLs are supported".to_owned())?;
    let (authority, path) = match rest.find('/') {
        Some(idx) => (&rest[..idx], &rest[idx..]),
        None => (rest, "/"),
    };
    if authority.is_empty() {
        return Err("missing host in URL".to_owned());
    }
    let (host, port) = match authority.rsplit_once(':') {
        Some((h, p)) => {
            let parsed = p
                .parse::<u16>()
                .map_err(|_| "invalid port in URL".to_owned())?;
            (h.to_owned(), parsed)
        }
        None => (authority.to_owned(), 443),
    };
    Ok((host, port, path.to_owned()))
}

#[cfg(windows)]
mod winhttp {
    use std::ffi::{OsStr, c_void};
    use std::io::Write;
    use std::os::windows::ffi::OsStrExt;
    use std::ptr;

    type HInternet = *mut c_void;
    type Bool = i32;

    const WINHTTP_ACCESS_TYPE_DEFAULT_PROXY: u32 = 0;
    const WINHTTP_ACCESS_TYPE_AUTOMATIC_PROXY: u32 = 4;
    const WINHTTP_FLAG_SECURE: u32 = 0x0080_0000;
    const WINHTTP_QUERY_STATUS_CODE: u32 = 19;
    const WINHTTP_QUERY_FLAG_NUMBER: u32 = 0x2000_0000;
    const WINHTTP_ADDREQ_FLAG_ADD: u32 = 0x2000_0000;

    #[link(name = "winhttp")]
    unsafe extern "system" {
        fn WinHttpOpen(
            psz_agent_w: *const u16,
            dw_access_type: u32,
            psz_proxy_w: *const u16,
            psz_proxy_bypass_w: *const u16,
            dw_flags: u32,
        ) -> HInternet;
        fn WinHttpSetTimeouts(
            h_internet: HInternet,
            n_resolve_timeout: i32,
            n_connect_timeout: i32,
            n_send_timeout: i32,
            n_receive_timeout: i32,
        ) -> Bool;
        fn WinHttpConnect(
            h_session: HInternet,
            pswz_server_name: *const u16,
            n_server_port: u16,
            dw_reserved: u32,
        ) -> HInternet;
        fn WinHttpOpenRequest(
            h_connect: HInternet,
            pwsz_verb: *const u16,
            pwsz_object_name: *const u16,
            pwsz_version: *const u16,
            pwsz_referrer: *const u16,
            ppwsz_accept_types: *const *const u16,
            dw_flags: u32,
        ) -> HInternet;
        fn WinHttpAddRequestHeaders(
            h_request: HInternet,
            lpsz_headers: *const u16,
            dw_headers_length: u32,
            dw_modifiers: u32,
        ) -> Bool;
        fn WinHttpSendRequest(
            h_request: HInternet,
            lpsz_headers: *const u16,
            dw_headers_length: u32,
            lp_optional: *mut c_void,
            dw_optional_length: u32,
            dw_total_length: u32,
            dw_context: usize,
        ) -> Bool;
        fn WinHttpReceiveResponse(h_request: HInternet, lp_reserved: *mut c_void) -> Bool;
        fn WinHttpQueryHeaders(
            h_request: HInternet,
            dw_info_level: u32,
            pwsz_name: *const u16,
            lp_buffer: *mut c_void,
            lpdw_buffer_length: *mut u32,
            lpdw_index: *mut u32,
        ) -> Bool;
        fn WinHttpReadData(
            h_request: HInternet,
            lp_buffer: *mut c_void,
            dw_number_of_bytes_to_read: u32,
            lpdw_number_of_bytes_read: *mut u32,
        ) -> Bool;
        fn WinHttpCloseHandle(h_internet: HInternet) -> Bool;
    }

    struct HandleGuard(HInternet);
    impl Drop for HandleGuard {
        fn drop(&mut self) {
            if !self.0.is_null() {
                unsafe {
                    let _ = WinHttpCloseHandle(self.0);
                }
            }
        }
    }

    fn to_wide(s: &str) -> Vec<u16> {
        OsStr::new(s).encode_wide().chain(Some(0)).collect()
    }

    /// Perform an HTTPS GET request natively via Windows WinHTTP (no PowerShell, no console).
    pub fn https_get_to_writer<W: Write>(
        url: &str,
        extra_headers: Option<&str>,
        receive_timeout_ms: i32,
        max_bytes: usize,
        writer: &mut W,
    ) -> Result<(), String> {
        let (host, port, path) = super::parse_https_url(url)?;
        let agent = format!("RustyRAR/{} (Build {})", super::current_version(), super::APP_BUILD);
        let agent_w = to_wide(&agent);
        let host_w = to_wide(&host);
        let verb_w = to_wide("GET");
        let path_w = to_wide(&path);

        let session_raw = unsafe {
            let h = WinHttpOpen(
                agent_w.as_ptr(),
                WINHTTP_ACCESS_TYPE_AUTOMATIC_PROXY,
                ptr::null(),
                ptr::null(),
                0,
            );
            if h.is_null() {
                WinHttpOpen(
                    agent_w.as_ptr(),
                    WINHTTP_ACCESS_TYPE_DEFAULT_PROXY,
                    ptr::null(),
                    ptr::null(),
                    0,
                )
            } else {
                h
            }
        };
        if session_raw.is_null() {
            return Err("WinHTTP session initialization failed".to_owned());
        }
        let session = HandleGuard(session_raw);

        unsafe {
            let _ = WinHttpSetTimeouts(session.0, 10_000, 12_000, 15_000, receive_timeout_ms);
        }

        let connect_raw = unsafe { WinHttpConnect(session.0, host_w.as_ptr(), port, 0) };
        if connect_raw.is_null() {
            return Err(format!("failed to connect to {host}:{port}"));
        }
        let connect = HandleGuard(connect_raw);

        let request_raw = unsafe {
            WinHttpOpenRequest(
                connect.0,
                verb_w.as_ptr(),
                path_w.as_ptr(),
                ptr::null(),
                ptr::null(),
                ptr::null(),
                WINHTTP_FLAG_SECURE,
            )
        };
        if request_raw.is_null() {
            return Err("failed to open HTTPS request".to_owned());
        }
        let request = HandleGuard(request_raw);

        if let Some(hdrs) = extra_headers {
            let hdrs_w = to_wide(hdrs);
            let _ = unsafe {
                WinHttpAddRequestHeaders(
                    request.0,
                    hdrs_w.as_ptr(),
                    u32::MAX,
                    WINHTTP_ADDREQ_FLAG_ADD,
                )
            };
        }

        let sent = unsafe {
            WinHttpSendRequest(
                request.0,
                ptr::null(),
                0,
                ptr::null_mut(),
                0,
                0,
                0,
            )
        };
        if sent == 0 {
            return Err("network request failed (check internet connection)".to_owned());
        }

        let received = unsafe { WinHttpReceiveResponse(request.0, ptr::null_mut()) };
        if received == 0 {
            return Err("no HTTP response received from server".to_owned());
        }

        let mut status_code: u32 = 0;
        let mut status_len = std::mem::size_of::<u32>() as u32;
        let queried = unsafe {
            WinHttpQueryHeaders(
                request.0,
                WINHTTP_QUERY_STATUS_CODE | WINHTTP_QUERY_FLAG_NUMBER,
                ptr::null(),
                (&mut status_code as *mut u32).cast(),
                &mut status_len,
                ptr::null_mut(),
            )
        };
        if queried == 0 || !(200..=299).contains(&status_code) {
            return Err(format!("server returned HTTP status {status_code}"));
        }

        let mut buf = vec![0u8; 64 * 1024];
        let mut total_written = 0usize;
        loop {
            let mut read_len: u32 = 0;
            let ok = unsafe {
                WinHttpReadData(
                    request.0,
                    buf.as_mut_ptr().cast(),
                    buf.len() as u32,
                    &mut read_len,
                )
            };
            if ok == 0 {
                return Err("network read interrupted".to_owned());
            }
            if read_len == 0 {
                break;
            }
            total_written = total_written.saturating_add(read_len as usize);
            if total_written > max_bytes {
                return Err("response exceeded maximum allowed size".to_owned());
            }
            writer
                .write_all(&buf[..read_len as usize])
                .map_err(|e| format!("failed to write response data: {e}"))?;
        }
        writer
            .flush()
            .map_err(|e| format!("failed to flush response data: {e}"))?;
        Ok(())
    }
}

#[cfg(windows)]
pub fn check_for_update() -> Result<UpdateInfo, String> {
    let mut body = Vec::new();
    winhttp::https_get_to_writer(
        REPO_API_LATEST,
        Some("Accept: application/vnd.github+json\r\n"),
        15_000,
        4 * 1024 * 1024,
        &mut body,
    )?;

    let raw = String::from_utf8_lossy(&body);
    let trimmed = raw.trim().trim_start_matches('\u{feff}');
    let json: serde_json::Value =
        serde_json::from_str(trimmed).map_err(|e| format!("invalid release metadata: {e}"))?;

    let tag = json["tag_name"]
        .as_str()
        .ok_or_else(|| "release tag missing".to_owned())?;
    let latest_version = tag.trim_start_matches('v').trim_start_matches('V').to_owned();
    let release_url = json["html_url"]
        .as_str()
        .unwrap_or("https://github.com/ReCodera-AI/RustyRAR/releases")
        .to_owned();
    let notes = json["body"].as_str().unwrap_or("").trim().to_owned();

    let mut installer_url = None;
    let mut installer_name = None;
    let mut installer_size = None;
    let mut installer_digest = None;
    if let Some(assets) = json["assets"].as_array() {
        for a in assets {
            if let Some(name) = a["name"].as_str() {
                let lower = name.to_lowercase();
                if lower.ends_with("-setup.exe") && lower.contains("windows") {
                    if let Some(url) = a["browser_download_url"].as_str() {
                        installer_url = Some(url.to_owned());
                        installer_name = Some(name.to_owned());
                        installer_size = a["size"].as_u64();
                        installer_digest = a["digest"].as_str().map(str::to_owned);
                        break;
                    }
                }
            }
        }
    }

    let current = current_version().to_owned();
    let update_available = is_newer(&latest_version, &current);

    Ok(UpdateInfo {
        current_version: current,
        latest_version,
        update_available,
        release_url,
        notes,
        installer_url,
        installer_name,
        installer_size,
        installer_digest,
    })
}

#[cfg(not(windows))]
pub fn check_for_update() -> Result<UpdateInfo, String> {
    Ok(UpdateInfo {
        current_version: current_version().to_owned(),
        latest_version: current_version().to_owned(),
        update_available: false,
        release_url: "https://github.com/ReCodera-AI/RustyRAR/releases".to_owned(),
        notes: String::new(),
        installer_url: None,
        installer_name: None,
        installer_size: None,
        installer_digest: None,
    })
}

#[cfg(windows)]
pub fn download_and_launch_installer(
    installer_url: &str,
    installer_name: &str,
) -> Result<(), String> {
    if !installer_url.starts_with(ALLOWED_DOWNLOAD_PREFIX) {
        return Err("refusing to download update from untrusted URL".to_owned());
    }
    let safe_name = PathBuf::from(installer_name)
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .filter(|n| n.to_lowercase().ends_with(".exe"))
        .ok_or_else(|| "invalid installer filename".to_owned())?;

    use sha2::{Digest, Sha256};
    use std::io::{Seek, Write};

    // Fetch trusted metadata independently of the frontend request.
    let latest = check_for_update()?;
    if latest.installer_url.as_deref() != Some(installer_url)
        || latest.installer_name.as_deref() != Some(&safe_name)
        || !latest.update_available
    {
        return Err("The selected installer is no longer the latest update.".into());
    }
    let expected = latest.installer_digest.as_deref()
        .and_then(|digest| digest.strip_prefix("sha256:"))
        .ok_or("Missing SHA-256 digest for the installer.")?;
    let folder = std::env::var_os("LOCALAPPDATA").map(PathBuf::from)
        .ok_or("Cannot locate the local application data folder.")?
        .join("RustyRAR").join("Updates");
    std::fs::create_dir_all(&folder).map_err(|e| e.to_string())?;
    let mut download = tempfile::Builder::new().suffix(".exe")
        .tempfile_in(&folder).map_err(|e| e.to_string())?;
    {
        let mut writer = std::io::BufWriter::new(download.as_file_mut());
        winhttp::https_get_to_writer(installer_url, None, 180_000, 256 * 1024 * 1024, &mut writer)?;
        writer.flush().map_err(|e| e.to_string())?;
    }
    let mut hash = Sha256::new();
    download.rewind().map_err(|e| e.to_string())?;
    std::io::copy(&mut download, &mut hash).map_err(|e| e.to_string())?;
    if format!("{:x}", hash.finalize()) != expected {
        return Err("Installer checksum mismatch.".into());
    }
    let path = folder.join(safe_name);
    drop(download.persist(&path).map_err(|e| e.to_string())?);
    std::process::Command::new(path)
        .spawn()
        .map_err(|e| format!("failed to launch installer: {e}"))?;

    Ok(())
}

#[cfg(not(windows))]
pub fn download_and_launch_installer(_url: &str, _name: &str) -> Result<(), String> {
    Err("one-click update is currently supported on Windows only".to_owned())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn semver_comparison_works() {
        assert!(is_newer("0.3.0", "0.2.0"));
        assert!(is_newer("v1.0.0", "0.9.9"));
        assert!(!is_newer("0.2.0", "0.2.0"));
        assert!(!is_newer("0.1.9", "0.2.0"));
    }

    #[test]
    fn https_url_parser_works() {
        let (host, port, path) = parse_https_url(REPO_API_LATEST).unwrap();
        assert_eq!(host, "api.github.com");
        assert_eq!(port, 443);
        assert_eq!(path, "/repos/ReCodera-AI/RustyRAR/releases/latest");
        assert!(parse_https_url("http://example.com").is_err());
    }
}
