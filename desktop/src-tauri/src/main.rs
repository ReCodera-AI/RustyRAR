#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use rustyrar_desktop::StartupAction;
use std::path::{Path, PathBuf};

fn ext_to_format(ext_or_path: &str) -> &'static str {
    let lower = ext_or_path.trim().to_ascii_lowercase();
    if lower.ends_with(".tar.gz") || lower.ends_with(".tgz") || lower == "tar.gz" || lower == "tgz" {
        "tar_gz"
    } else if lower.ends_with(".tar.zst")
        || lower.ends_with(".tzst")
        || lower == "tar.zst"
        || lower == "tzst"
    {
        "tar_zst"
    } else if lower.ends_with(".7z") || lower == "7z" {
        "seven_z"
    } else if lower.ends_with(".zst") || lower.ends_with(".zstd") || lower == "zst" || lower == "zstd" {
        "zst"
    } else if lower.ends_with(".tar") || lower == "tar" {
        "tar"
    } else if lower.ends_with(".gz") || lower == "gz" {
        "gz"
    } else {
        "zip"
    }
}

fn compute_auto_output_path(input: &str, ext: &str) -> String {
    let p = Path::new(input);
    let clean_ext = ext.trim().trim_start_matches('.');
    let parent = p.parent().filter(|d| !d.as_os_str().is_empty()).unwrap_or_else(|| Path::new("."));
    let stem = if p.is_dir() {
        p.file_name().unwrap_or_default().to_string_lossy().into_owned()
    } else {
        let s = p.file_stem().unwrap_or_default().to_string_lossy().into_owned();
        if s.is_empty() {
            p.file_name().unwrap_or_default().to_string_lossy().into_owned()
        } else {
            s
        }
    };
    let base = if stem.is_empty() { "archive".to_owned() } else { stem };

    let candidate = parent.join(format!("{base}.{clean_ext}"));
    if !candidate.exists() {
        return candidate.to_string_lossy().into_owned();
    }
    for i in 2..=999 {
        let next = parent.join(format!("{base} ({i}).{clean_ext}"));
        if !next.exists() {
            return next.to_string_lossy().into_owned();
        }
    }
    candidate.to_string_lossy().into_owned()
}

fn explorer_inputs(args: &[String]) -> Vec<String> {
    // Explorer passes selected files separated by spaces when they are
    // not quoted, so merge tokens back into existing paths.
    let mut inputs: Vec<String> = Vec::new();
    let mut i = 0usize;
    while i < args.len() {
        let mut candidate = args[i].clone();
        let mut j = i;
        while !std::path::Path::new(&candidate).exists() && j + 1 < args.len() {
            j += 1;
            candidate = format!("{} {}", candidate, args[j]);
        }
        if j > i && std::path::Path::new(&candidate).exists() {
            inputs.push(candidate);
            i = j + 1;
        } else {
            inputs.push(args[i].clone());
            i += 1;
        }
    }
    inputs
}

fn main() {
    let args: Vec<String> = std::env::args().collect();

    // Support direct Explorer context menu actions inside the desktop GUI:
    //   rustyrar-desktop.exe extract --here <archive>
    //   rustyrar-desktop.exe extract --to-folder <archive>
    //   rustyrar-desktop.exe extract --smart <archive>
    //   rustyrar-desktop.exe add <input...>
    //   rustyrar-desktop.exe create --auto-out <ext> <input...>
    //   rustyrar-desktop.exe create <output> <input...>
    if args.len() >= 3 {
        match args[1].as_str() {
            "extract" => {
                let action = if args[2] == "--here" && args.len() >= 4 {
                    StartupAction::ExtractHere {
                        archive_path: args[3].clone(),
                    }
                } else if args[2] == "--to-folder" && args.len() >= 4 {
                    StartupAction::ExtractToFolder {
                        archive_path: args[3].clone(),
                    }
                } else if args[2] == "--smart" && args.len() >= 4 {
                    StartupAction::SmartExtract {
                        archive_path: args[3].clone(),
                    }
                } else {
                    StartupAction::ExtractToFolder {
                        archive_path: args[2].clone(),
                    }
                };
                rustyrar_desktop::run_with_action(None, Some(action));
                return;
            }
            "add" => {
                let inputs: Vec<String> = explorer_inputs(&args[2..]);
                if !inputs.is_empty() {
                    rustyrar_desktop::run_with_action(None, Some(StartupAction::AddToArchive { inputs }));
                    return;
                }
            }
            "create" if args[2] == "--auto-out" && args.len() >= 5 => {
                let ext = &args[3];
                let inputs: Vec<String> = explorer_inputs(&args[4..]);
                let output_path = compute_auto_output_path(&inputs[0], ext);
                let format = ext_to_format(ext).to_owned();
                let action = StartupAction::CreateArchive {
                    output_path,
                    format,
                    inputs,
                };
                rustyrar_desktop::run_with_action(None, Some(action));
                return;
            }
            "create" if args.len() >= 4 => {
                let inputs = explorer_inputs(&args[3..]);
                let output_path = args[2].clone();
                let format = ext_to_format(&output_path).to_owned();
                let action = StartupAction::CreateArchive {
                    output_path,
                    format,
                    inputs,
                };
                rustyrar_desktop::run_with_action(None, Some(action));
                return;
            }
            _ => {}
        }
    }

    let startup = args
        .get(1)
        .filter(|a| !a.starts_with('-'))
        .map(PathBuf::from)
        .filter(|p| p.exists());

    rustyrar_desktop::run_with_action(startup, None);
}
