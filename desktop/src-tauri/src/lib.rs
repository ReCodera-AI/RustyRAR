mod context_menu;
mod updater;

use context_menu::ContextMenuStatus;
use updater::UpdateInfo;
use rustyrar_core::{
    ArchiveFormat, ArchiveListing, CancelToken, CompressionLevel, CreateOptions, ExtractOptions, ExtractTarget,
    NameEncoding, OperationSummary, PreviewContent, ProgressEvent, ProgressTracker, RustyRarError,
    TestSummary, add_entries_to_archive, create_archive, extract_archive, list_archive, preview_entry,
    test_archive,
};
use serde::Serialize;
use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use tauri::{AppHandle, Emitter, Manager, State};

#[derive(Debug, Clone, Serialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum StartupAction {
    #[serde(rename_all = "camelCase")]
    ExtractHere { archive_path: String },
    #[serde(rename_all = "camelCase")]
    ExtractToFolder { archive_path: String },
    #[serde(rename_all = "camelCase")]
    SmartExtract { archive_path: String },
    #[serde(rename_all = "camelCase")]
    CreateZip {
        output_path: String,
        inputs: Vec<String>,
    },
    #[serde(rename_all = "camelCase")]
    CreateArchive {
        output_path: String,
        format: String,
        inputs: Vec<String>,
    },
    #[serde(rename_all = "camelCase")]
    AddToArchive { inputs: Vec<String> },
}

struct ActiveJob {
    cancel: CancelToken,
    tracker: Arc<ProgressTracker>,
}

#[derive(Default)]
pub struct AppState {
    next_job_id: AtomicU64,
    active_jobs: Mutex<HashMap<u64, ActiveJob>>,
    startup_archive: Mutex<Option<PathBuf>>,
    startup_action: Mutex<Option<StartupAction>>,
    drag_staging_dirs: Mutex<Vec<tempfile::TempDir>>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct JobProgressPayload {
    job_id: u64,
    progress: ProgressEvent,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct JobFinishedPayload {
    job_id: u64,
    ok: bool,
    cancelled: bool,
    summary: Option<OperationSummary>,
    test_summary: Option<TestSummary>,
    error: Option<String>,
    error_code: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DiskItem {
    pub path: String,
    pub name: String,
    pub is_dir: bool,
    pub size: u64,
    pub is_archive: bool,
    pub modified: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct QuickPlace {
    pub id: String,
    pub label: String,
    pub path: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CommandError {
    pub code: String,
    pub message: String,
}

impl From<RustyRarError> for CommandError {
    fn from(err: RustyRarError) -> Self {
        let code = match &err {
            RustyRarError::PasswordRequired => "password_required",
            RustyRarError::InvalidPassword => "invalid_password",
            RustyRarError::UnsafePath { .. } => "zip_slip_blocked",
            RustyRarError::Cancelled => "cancelled",
            RustyRarError::AlreadyExists(_) => "already_exists",
            _ => "operation_failed",
        };
        Self {
            code: code.to_owned(),
            message: err.to_string(),
        }
    }
}

#[tauri::command]
fn get_startup_archive(state: State<'_, AppState>) -> Option<String> {
    state
        .startup_archive
        .lock()
        .ok()
        .and_then(|g| g.as_ref().map(|p| p.to_string_lossy().into_owned()))
}

#[tauri::command]
fn get_startup_action(state: State<'_, AppState>) -> Option<StartupAction> {
    state
        .startup_action
        .lock()
        .ok()
        .and_then(|g| g.clone())
}

/// Path of the shared native settings file (same as rustyrar-native).
fn settings_file() -> Option<std::path::PathBuf> {
    #[cfg(windows)]
    {
        return std::env::var_os("LOCALAPPDATA")
            .map(|b| std::path::PathBuf::from(b).join("RustyRAR").join("native_settings.json"));
    }
    #[cfg(not(windows))]
    {
        if let Some(xdg) = std::env::var_os("XDG_CONFIG_HOME") {
            return Some(std::path::PathBuf::from(xdg).join("rustyrar").join("native_settings.json"));
        }
        return std::env::var_os("HOME")
            .map(|h| std::path::PathBuf::from(h).join(".config").join("rustyrar").join("native_settings.json"));
    }
}

#[tauri::command]
fn get_quick_close_delay() -> u64 {
    settings_file()
        .and_then(|p| std::fs::read_to_string(p).ok())
        .and_then(|txt| serde_json::from_str::<serde_json::Value>(&txt).ok())
        .and_then(|v| v.get("quick_close_delay_secs").and_then(|x| x.as_u64()))
        .unwrap_or(3)
}

#[tauri::command]
fn set_quick_close_delay(secs: u64) {
    if let Some(p) = settings_file() {
        if let Some(parent) = p.parent() {
            let _ = std::fs::create_dir_all(parent);
        }
        let mut obj = settings_file()
            .and_then(|p| std::fs::read_to_string(p).ok())
            .and_then(|txt| serde_json::from_str::<serde_json::Value>(&txt).ok())
            .unwrap_or_else(|| serde_json::Value::Object(serde_json::Map::new()));
        if let Some(map) = obj.as_object_mut() {
            map.insert("quick_close_delay_secs".to_owned(), serde_json::json!(secs));
        }
        if let Ok(s) = serde_json::to_string_pretty(&obj) {
            let _ = std::fs::write(p, s);
        }
    }
}

#[tauri::command]
async fn list_archive_cmd(
    path: String,
    password: Option<String>,
) -> Result<ArchiveListing, CommandError> {
    tokio::task::spawn_blocking(move || {
        let pw = password.as_deref().filter(|s| !s.is_empty());
        list_archive(Path::new(&path), pw).map_err(CommandError::from)
    })
    .await
    .map_err(|e| CommandError {
        code: "join_error".to_owned(),
        message: e.to_string(),
    })?
}

#[tauri::command]
async fn preview_entry_cmd(
    archive_path: String,
    entry_path: String,
    password: Option<String>,
) -> Result<PreviewContent, CommandError> {
    tokio::task::spawn_blocking(move || {
        let pw = password.as_deref().filter(|s| !s.is_empty());
        preview_entry(Path::new(&archive_path), &entry_path, pw).map_err(CommandError::from)
    })
    .await
    .map_err(|e| CommandError {
        code: "join_error".to_owned(),
        message: e.to_string(),
    })?
}

#[tauri::command]
fn start_extract_cmd(
    app: AppHandle,
    state: State<'_, AppState>,
    options: ExtractOptions,
    threads: Option<usize>,
) -> Result<u64, CommandError> {
    let job_id = state.next_job_id.fetch_add(1, Ordering::SeqCst) + 1;
    let cancel = CancelToken::new();
    let app_ev = app.clone();
    let tracker = Arc::new(ProgressTracker::new("extract", 0, 0, move |progress| {
        let _ = app_ev.emit(
            "rustyrar://progress",
            JobProgressPayload { job_id, progress },
        );
    }));
    if let Ok(mut jobs) = state.active_jobs.lock() {
        jobs.insert(
            job_id,
            ActiveJob {
                cancel: cancel.clone(),
                tracker: Arc::clone(&tracker),
            },
        );
    }

    let worker_threads = threads.unwrap_or(0);
    let app_clone = app.clone();

    tauri::async_runtime::spawn_blocking(move || {
        let result = extract_archive(&options, worker_threads, &tracker, &cancel);
        finish_job(&app_clone, job_id, result.map(|s| (Some(s), None)));
    });

    Ok(job_id)
}

#[tauri::command]
fn start_create_cmd(
    app: AppHandle,
    state: State<'_, AppState>,
    options: CreateOptions,
    rar_exe_path: Option<String>,
) -> Result<u64, CommandError> {
    let job_id = state.next_job_id.fetch_add(1, Ordering::SeqCst) + 1;
    let cancel = CancelToken::new();
    let app_ev = app.clone();
    let tracker = Arc::new(ProgressTracker::new("create", 0, 0, move |progress| {
        let _ = app_ev.emit(
            "rustyrar://progress",
            JobProgressPayload { job_id, progress },
        );
    }));
    if let Ok(mut jobs) = state.active_jobs.lock() {
        jobs.insert(
            job_id,
            ActiveJob {
                cancel: cancel.clone(),
                tracker: Arc::clone(&tracker),
            },
        );
    }

    let app_clone = app.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let result = if options.format == ArchiveFormat::Rar {
            create_rar_external(&options, rar_exe_path.as_deref(), &tracker, &cancel)
        } else {
            create_archive(&options, &tracker, &cancel)
        };
        finish_job(&app_clone, job_id, result.map(|s| (Some(s), None)));
    });

    Ok(job_id)
}

#[tauri::command]
fn detect_rar_exe_cmd() -> Option<String> {
    detect_rar_exe().map(|p| p.to_string_lossy().into_owned())
}

fn detect_rar_exe() -> Option<PathBuf> {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;

        for cand in [
            r"C:\Program Files\WinRAR\Rar.exe",
            r"C:\Program Files (x86)\WinRAR\Rar.exe",
        ] {
            let p = PathBuf::from(cand);
            if p.is_file() {
                return Some(p);
            }
        }
        if let Ok(out) = std::process::Command::new("where.exe")
            .arg("rar.exe")
            .creation_flags(CREATE_NO_WINDOW)
            .output()
        {
            if out.status.success() {
                if let Some(line) = String::from_utf8_lossy(&out.stdout).lines().next() {
                    let p = PathBuf::from(line.trim());
                    if p.is_file() {
                        return Some(p);
                    }
                }
            }
        }
        None
    }
    #[cfg(not(windows))]
    {
        None
    }
}

fn create_rar_external(
    options: &CreateOptions,
    rar_exe_path: Option<&str>,
    tracker: &ProgressTracker,
    cancel: &CancelToken,
) -> Result<OperationSummary, RustyRarError> {
    cancel.check()?;
    let exe_path = rar_exe_path
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(PathBuf::from)
        .or_else(detect_rar_exe)
        .filter(|p| p.is_file())
        .ok_or_else(|| {
            RustyRarError::InvalidInput(
                "Creating .rar archives requires WinRAR's external Rar.exe. Configure its path in Settings."
                    .to_owned(),
            )
        })?;

    if options.inputs.is_empty() {
        return Err(RustyRarError::InvalidInput(
            "at least one input file or folder is required".to_owned(),
        ));
    }
    if let Some(parent) = options.output_path.parent() {
        fs::create_dir_all(parent)?;
    }

    let m_flag = match options.level {
        CompressionLevel::Store => "-m0",
        CompressionLevel::Fast => "-m1",
        CompressionLevel::Normal => "-m3",
        CompressionLevel::Maximum => "-m5",
    };

    tracker.set_totals(options.inputs.len() as u64, 0);
    tracker.set_current_file(
        options
            .output_path
            .file_name()
            .unwrap_or_default()
            .to_string_lossy(),
    );

    let mut cmd = std::process::Command::new(&exe_path);
    cmd.args(["a", "-r", "-ep1", "-y", m_flag]);
    if let Some(pw) = options.password.as_deref().filter(|s| !s.is_empty()) {
        cmd.arg(format!("-p{pw}"));
    }
    cmd.arg(&options.output_path);
    for input in &options.inputs {
        cmd.arg(input);
    }
    cmd.stdout(std::process::Stdio::piped())
        .stderr(std::process::Stdio::piped());

    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0800_0000);
    }

    let mut child = cmd
        .spawn()
        .map_err(|e| RustyRarError::Rar(format!("failed to launch Rar.exe: {e}")))?;

    loop {
        if cancel.is_cancelled() {
            let _ = child.kill();
            let _ = child.wait();
            let _ = fs::remove_file(&options.output_path);
            return Err(RustyRarError::Cancelled);
        }
        match child.try_wait() {
            Ok(Some(_)) => break,
            Ok(None) => std::thread::sleep(std::time::Duration::from_millis(60)),
            Err(e) => return Err(RustyRarError::Rar(format!("Rar.exe wait error: {e}"))),
        }
    }

    let out = child
        .wait_with_output()
        .map_err(|e| RustyRarError::Rar(format!("Rar.exe output error: {e}")))?;
    if !out.status.success() {
        let err_txt = String::from_utf8_lossy(&out.stderr);
        let std_txt = String::from_utf8_lossy(&out.stdout);
        let detail = if !err_txt.trim().is_empty() {
            err_txt.trim()
        } else {
            std_txt.trim()
        };
        return Err(RustyRarError::Rar(format!(
            "Rar.exe failed (exit {}): {}",
            out.status.code().unwrap_or(-1),
            detail.lines().last().unwrap_or("unknown error")
        )));
    }

    let bytes = fs::metadata(&options.output_path)
        .map(|m| m.len())
        .unwrap_or(0);
    tracker.inc_bytes(bytes);
    tracker.inc_files(options.inputs.len() as u64);
    tracker.finish();
    let snap = tracker.snapshot();

    Ok(OperationSummary {
        output_path: options.output_path.clone(),
        format: ArchiveFormat::Rar,
        files_processed: options.inputs.len() as u64,
        bytes_processed: bytes,
        elapsed_ms: snap.elapsed_ms,
        volume_count: 1,
        unmarked_files: 0,
        average_speed_mb_s: snap.speed_mb_s,
    })
}

#[tauri::command]
async fn delete_zip_entries_cmd(
    archive_path: String,
    entries: Vec<String>,
    expected_size: u64,
    expected_count: usize,
) -> Result<(), CommandError> {
    tokio::task::spawn_blocking(move || {
        rustyrar_core::formats::zip_utf8::delete_zip_entries(
            Path::new(&archive_path), &entries, expected_size, expected_count,
        ).map_err(CommandError::from)
    }).await.map_err(|e| CommandError { code: "join_error".into(), message: e.to_string() })?
}

#[tauri::command]
fn start_add_cmd(
    app: AppHandle,
    state: State<'_, AppState>,
    archive_path: String,
    inputs: Vec<String>,
) -> Result<u64, CommandError> {
    if inputs.is_empty() {
        return Err(CommandError {
            code: "invalid_input".to_owned(),
            message: "at least one file or folder is required".to_owned(),
        });
    }
    let job_id = state.next_job_id.fetch_add(1, Ordering::SeqCst) + 1;
    let cancel = CancelToken::new();
    let app_ev = app.clone();
    let tracker = Arc::new(ProgressTracker::new("add", 0, 0, move |progress| {
        let _ = app_ev.emit(
            "rustyrar://progress",
            JobProgressPayload { job_id, progress },
        );
    }));
    if let Ok(mut jobs) = state.active_jobs.lock() {
        jobs.insert(
            job_id,
            ActiveJob {
                cancel: cancel.clone(),
                tracker: Arc::clone(&tracker),
            },
        );
    }

    let app_clone = app.clone();
    let inputs_owned: Vec<PathBuf> = inputs.into_iter().map(PathBuf::from).collect();
    tauri::async_runtime::spawn_blocking(move || {
        let result = add_entries_to_archive(
            Path::new(&archive_path),
            &inputs_owned,
            CompressionLevel::Normal,
            &tracker,
            &cancel,
        );
        finish_job(&app_clone, job_id, result.map(|s| (Some(s), None)));
    });

    Ok(job_id)
}

#[tauri::command]
fn start_test_cmd(
    app: AppHandle,
    state: State<'_, AppState>,
    archive_path: String,
    password: Option<String>,
) -> Result<u64, CommandError> {
    let job_id = state.next_job_id.fetch_add(1, Ordering::SeqCst) + 1;
    let cancel = CancelToken::new();
    let app_ev = app.clone();
    let tracker = Arc::new(ProgressTracker::new("test", 0, 0, move |progress| {
        let _ = app_ev.emit(
            "rustyrar://progress",
            JobProgressPayload { job_id, progress },
        );
    }));
    if let Ok(mut jobs) = state.active_jobs.lock() {
        jobs.insert(
            job_id,
            ActiveJob {
                cancel: cancel.clone(),
                tracker: Arc::clone(&tracker),
            },
        );
    }

    let app_clone = app.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let result = test_archive(
            Path::new(&archive_path),
            password.as_deref(),
            &tracker,
            &cancel,
        );
        finish_job(&app_clone, job_id, result.map(|t| (None, Some(t))));
    });

    Ok(job_id)
}

fn finish_job(
    app: &AppHandle,
    job_id: u64,
    result: Result<(Option<OperationSummary>, Option<TestSummary>), RustyRarError>,
) {
    let state: State<'_, AppState> = app.state();
    if let Ok(mut jobs) = state.active_jobs.lock() {
        jobs.remove(&job_id);
    }

    let payload = match result {
        Ok((summary, test_summary)) => JobFinishedPayload {
            job_id,
            ok: true,
            cancelled: false,
            summary,
            test_summary,
            error: None,
            error_code: None,
        },
        Err(RustyRarError::Cancelled) => JobFinishedPayload {
            job_id,
            ok: false,
            cancelled: true,
            summary: None,
            test_summary: None,
            error: Some("Operation cancelled.".to_owned()),
            error_code: Some("cancelled".to_owned()),
        },
        Err(err) => {
            let cmd_err = CommandError::from(err);
            JobFinishedPayload {
                job_id,
                ok: false,
                cancelled: false,
                summary: None,
                test_summary: None,
                error: Some(cmd_err.message),
                error_code: Some(cmd_err.code),
            }
        }
    };

    let _ = app.emit("rustyrar://job-done", payload);
}

#[tauri::command]
fn cancel_job_cmd(state: State<'_, AppState>, job_id: u64) -> bool {
    if let Ok(jobs) = state.active_jobs.lock() {
        if let Some(job) = jobs.get(&job_id) {
            job.cancel.cancel();
            return true;
        }
    }
    false
}

#[tauri::command]
fn set_job_paused_cmd(state: State<'_, AppState>, job_id: u64, paused: bool) -> bool {
    if let Ok(jobs) = state.active_jobs.lock() {
        if let Some(job) = jobs.get(&job_id) {
            job.cancel.set_paused(paused);
            job.tracker.set_paused(paused);
            return true;
        }
    }
    false
}

/// Extract selected entries into a safe temporary directory for native drag-out to Explorer.
#[tauri::command]
async fn prepare_drag_out_cmd(
    app: AppHandle,
    archive_path: String,
    entries: Vec<String>,
    password: Option<String>,
) -> Result<Vec<String>, CommandError> {
    if entries.is_empty() {
        return Err(CommandError {
            code: "invalid_input".to_owned(),
            message: "select at least one entry to drag out".to_owned(),
        });
    }

    tokio::task::spawn_blocking(move || {
        let staging = tempfile::Builder::new()
            .prefix("rustyrar-drag-")
            .tempdir()
            .map_err(|e| CommandError {
                code: "io_error".to_owned(),
                message: e.to_string(),
            })?;

        let opts = ExtractOptions {
            archive_path: PathBuf::from(&archive_path),
            target: ExtractTarget::Custom(staging.path().to_path_buf()),
            password,
            selected_entries: entries.clone(),
            overwrite: true,
            name_encoding: NameEncoding::Auto,
        };
        let tracker = ProgressTracker::noop("drag-extract");
        let cancel = CancelToken::new();
        extract_archive(&opts, 0, &tracker, &cancel).map_err(CommandError::from)?;

        let mut out_paths = Vec::new();
        for entry in entries {
            let trimmed = entry.trim_end_matches('/');
            let disk = staging.path().join(trimmed.replace('/', std::path::MAIN_SEPARATOR_STR));
            if disk.exists() {
                out_paths.push(disk.to_string_lossy().into_owned());
            }
        }

        if let Ok(mut dirs) = app.state::<AppState>().drag_staging_dirs.lock() {
            // Keep at most 4 recent drag staging buffers alive so OS paste/drop finishes safely
            if dirs.len() >= 4 {
                dirs.remove(0);
            }
            dirs.push(staging);
        }

        Ok(out_paths)
    })
    .await
    .map_err(|e| CommandError {
        code: "join_error".to_owned(),
        message: e.to_string(),
    })?
}

#[tauri::command]
fn get_quick_places_cmd() -> Vec<QuickPlace> {
    let mut places = Vec::new();
    let home = std::env::var_os("USERPROFILE")
        .or_else(|| std::env::var_os("HOME"))
        .map(PathBuf::from);
    if let Some(h) = home {
        if h.exists() {
            places.push(QuickPlace {
                id: "home".to_owned(),
                label: "Home".to_owned(),
                path: h.to_string_lossy().into_owned(),
            });
        }
        for (id, label, sub) in [
            ("desktop", "Desktop", "Desktop"),
            ("downloads", "Downloads", "Downloads"),
            ("documents", "Documents", "Documents"),
        ] {
            let p = h.join(sub);
            if p.exists() {
                places.push(QuickPlace {
                    id: id.to_owned(),
                    label: label.to_owned(),
                    path: p.to_string_lossy().into_owned(),
                });
            }
        }
    }
    places
}

#[tauri::command]
async fn list_disk_directory_cmd(path: String) -> Result<Vec<DiskItem>, CommandError> {
    tokio::task::spawn_blocking(move || {
        let dir = PathBuf::from(&path);
        let mut items = Vec::new();
        let read_dir = fs::read_dir(&dir).map_err(RustyRarError::from)?;
        for entry in read_dir.flatten() {
            let meta = match entry.metadata() {
                Ok(m) => m,
                Err(_) => continue,
            };
            let p = entry.path();
            let name = entry.file_name().to_string_lossy().into_owned();
            let is_dir = meta.is_dir();
            let is_archive = !is_dir && rustyrar_core::detect_by_extension(&p).is_ok();
            // Show only folders and supported archive formats in the disk browser.
            if !is_dir && !is_archive {
                continue;
            }
            let modified = meta.modified().ok().and_then(|t| {
                t.duration_since(std::time::UNIX_EPOCH)
                    .ok()
                    .and_then(|d| {
                        rustyrar_core::formats::format_unix_timestamp(d.as_secs())
                    })
            });
            items.push(DiskItem {
                path: p.to_string_lossy().into_owned(),
                name,
                is_dir,
                size: if is_dir { 0 } else { meta.len() },
                is_archive,
                modified,
            });
        }
        items.sort_by(|a, b| b.is_dir.cmp(&a.is_dir).then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase())));
        Ok(items)
    })
    .await
    .map_err(|e| CommandError {
        code: "join_error".to_owned(),
        message: e.to_string(),
    })?
}

#[tauri::command]
fn get_context_menu_status_cmd() -> ContextMenuStatus {
    context_menu::status()
}

#[tauri::command]
fn set_context_menu_enabled_cmd(enabled: bool) -> Result<ContextMenuStatus, String> {
    context_menu::set_enabled(enabled)
}

#[tauri::command]
fn get_app_version_cmd() -> String {
    updater::current_version().to_owned()
}

#[tauri::command]
async fn check_for_update_cmd() -> Result<UpdateInfo, String> {
    tauri::async_runtime::spawn_blocking(updater::check_for_update)
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn install_update_cmd(
    app: AppHandle,
    installer_url: String,
    installer_name: String,
) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        updater::download_and_launch_installer(&installer_url, &installer_name)
    })
    .await
    .map_err(|e| e.to_string())??;

    // Exit cleanly so the installer can replace the binaries in-place.
    app.exit(0);
    Ok(())
}

#[tauri::command]
fn set_window_mode_cmd(app: AppHandle, compact: bool) -> Result<(), String> {
    let win = app
        .get_webview_window("main")
        .ok_or_else(|| "main window not found".to_owned())?;
    if compact {
        let _ = win.set_min_size(Some(tauri::LogicalSize::new(420.0, 290.0)));
        let _ = win.set_size(tauri::LogicalSize::new(468.0, 356.0));
    } else {
        let _ = win.set_min_size(Some(tauri::LogicalSize::new(900.0, 580.0)));
        let _ = win.set_size(tauri::LogicalSize::new(1240.0, 800.0));
    }
    let _ = win.center();
    Ok(())
}

#[tauri::command]
fn open_folder_cmd(path: String) -> Result<(), String> {
    #[cfg(windows)]
    {
        let p = Path::new(&path);
        if !p.exists() {
            return Err(format!("path does not exist: {path}"));
        }
        let mut cmd = std::process::Command::new("explorer.exe");
        if p.is_file() {
            cmd.arg(format!("/select,{path}"));
        } else {
            cmd.arg(&path);
        }
        cmd.spawn()
            .map_err(|e| format!("failed to open folder: {e}"))?;
        Ok(())
    }
    #[cfg(not(windows))]
    {
        let _ = path;
        Err("not supported on this OS".to_owned())
    }
}

#[tauri::command]
fn is_archive_file_cmd(path: String) -> bool {
    rustyrar_core::detect_format(Path::new(&path)).is_ok()
}

#[tauri::command]
fn filter_existing_paths_cmd(paths: Vec<String>) -> Vec<String> {
    paths
        .into_iter()
        .filter(|p| {
            let trimmed = p.trim();
            !trimmed.is_empty() && Path::new(trimmed).exists()
        })
        .collect()
}

#[cfg(windows)]
fn configure_webview2_fallback() {
    if std::env::var_os("WEBVIEW2_BROWSER_EXECUTABLE_FOLDER").is_some() {
        return;
    }

    // 1. Prefer a bundled Fixed Version WebView2 folder right beside the executable (offline / portable).
    if let Ok(exe) = std::env::current_exe() {
        if let Some(dir) = exe.parent() {
            if let Some(found) = find_webview2_folder(&dir.join("webview2")) {
                // SAFETY: executed once at process startup before Tauri spawns worker threads.
                unsafe {
                    std::env::set_var("WEBVIEW2_BROWSER_EXECUTABLE_FOLDER", &found);
                }
                return;
            }
        }
    }

    // 2. Check per-user portable WebView2 folder.
    if let Some(local_app) = std::env::var_os("LOCALAPPDATA").map(PathBuf::from) {
        if let Some(found) = find_webview2_folder(&local_app.join("Programs").join("rustyrar-webview2")) {
            unsafe {
                std::env::set_var("WEBVIEW2_BROWSER_EXECUTABLE_FOLDER", &found);
            }
            return;
        }
    }

    // 3. Standard Evergreen WebView2 Runtime installations (system-wide or per-user).
    for sys_root in [
        PathBuf::from(r"C:\Program Files (x86)\Microsoft\EdgeWebView\Application"),
        PathBuf::from(r"C:\Program Files\Microsoft\EdgeWebView\Application"),
    ] {
        if find_webview2_folder(&sys_root).is_some() {
            return;
        }
    }
    if let Some(local_app) = std::env::var_os("LOCALAPPDATA").map(PathBuf::from) {
        let user_wv = local_app
            .join("Microsoft")
            .join("EdgeWebView")
            .join("Application");
        if find_webview2_folder(&user_wv).is_some() {
            return;
        }
    }

    // 4. Fallback to Microsoft Edge browser's own WebView2 binaries if standalone runtime is absent.
    for edge_root in [
        PathBuf::from(r"C:\Program Files (x86)\Microsoft\Edge\Application"),
        PathBuf::from(r"C:\Program Files\Microsoft\Edge\Application"),
    ] {
        if let Some(found) = find_webview2_folder(&edge_root) {
            unsafe {
                std::env::set_var("WEBVIEW2_BROWSER_EXECUTABLE_FOLDER", &found);
            }
            return;
        }
    }
}

#[cfg(windows)]
fn find_webview2_folder(app_root: &Path) -> Option<PathBuf> {
    if app_root.join("msedgewebview2.exe").is_file() {
        return Some(app_root.to_path_buf());
    }
    let entries = fs::read_dir(app_root).ok()?;
    let mut matches: Vec<PathBuf> = entries
        .flatten()
        .map(|e| e.path())
        .filter(|p| p.is_dir() && p.join("msedgewebview2.exe").is_file())
        .collect();
    matches.sort();
    matches.pop()
}

#[cfg(windows)]
fn show_startup_error(msg: &str) {
    use std::ffi::OsStr;
    use std::os::windows::ffi::OsStrExt;

    #[link(name = "user32")]
    unsafe extern "system" {
        fn MessageBoxW(hwnd: *mut core::ffi::c_void, text: *const u16, caption: *const u16, utype: u32) -> i32;
    }

    let wide_text: Vec<u16> = OsStr::new(msg).encode_wide().chain(Some(0)).collect();
    let wide_cap: Vec<u16> = OsStr::new("RustyRAR Startup Error")
        .encode_wide()
        .chain(Some(0))
        .collect();
    unsafe {
        MessageBoxW(
            core::ptr::null_mut(),
            wide_text.as_ptr(),
            wide_cap.as_ptr(),
            0x10,
        );
    }
}

#[cfg(windows)]
fn install_panic_hook() {
    std::panic::set_hook(Box::new(|info| {
        let bt = std::backtrace::Backtrace::force_capture();
        let report = format!("RustyRAR panic: {info}\n\nBacktrace:\n{bt}\n");
        if let Some(local_app) = std::env::var_os("LOCALAPPDATA").map(PathBuf::from) {
            let log_dir = local_app.join("RustyRAR");
            let _ = fs::create_dir_all(&log_dir);
            let _ = fs::write(log_dir.join("crash.log"), &report);
        }
        let short = format!(
            "RustyRAR encountered an unexpected error:\n\n{info}\n\nDetails were saved to %LOCALAPPDATA%\\RustyRAR\\crash.log"
        );
        show_startup_error(&short);
    }));
}

pub fn run(startup_archive: Option<PathBuf>) {
    run_with_action(startup_archive, None);
}

pub fn run_with_action(
    startup_archive: Option<PathBuf>,
    startup_action: Option<StartupAction>,
) {
    #[cfg(windows)]
    {
        install_panic_hook();
        configure_webview2_fallback();
    }

    let start_compact = !matches!(startup_action, None | Some(StartupAction::AddToArchive { .. }));
    let state = AppState {
        startup_archive: Mutex::new(startup_archive),
        startup_action: Mutex::new(startup_action),
        ..Default::default()
    };

    if let Err(err) = tauri::Builder::default()
        .manage(state)
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_drag::init())
        .setup(move |app| {
            if start_compact {
                if let Some(win) = app.get_webview_window("main") {
                    let _ = win.set_min_size(Some(tauri::LogicalSize::new(420.0, 290.0)));
                    let _ = win.set_size(tauri::LogicalSize::new(468.0, 356.0));
                    let _ = win.center();
                }
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_startup_archive,
            get_startup_action,
            get_quick_close_delay,
            set_quick_close_delay,
            list_archive_cmd,
            preview_entry_cmd,
            start_extract_cmd,
            start_create_cmd,
            start_add_cmd,
            delete_zip_entries_cmd,
            start_test_cmd,
            detect_rar_exe_cmd,
            cancel_job_cmd,
            set_job_paused_cmd,
            prepare_drag_out_cmd,
            get_quick_places_cmd,
            list_disk_directory_cmd,
            get_context_menu_status_cmd,
            set_context_menu_enabled_cmd,
            get_app_version_cmd,
            check_for_update_cmd,
            install_update_cmd,
            set_window_mode_cmd,
            open_folder_cmd,
            is_archive_file_cmd,
            filter_existing_paths_cmd,
        ])
        .run(tauri::generate_context!())
    {
        let msg = format!(
            "RustyRAR could not start the desktop interface:\n\n{err}\n\nEnsure Microsoft Edge WebView2 Runtime is installed."
        );
        #[cfg(windows)]
        show_startup_error(&msg);
        #[cfg(not(windows))]
        eprintln!("{msg}");
    }
}
