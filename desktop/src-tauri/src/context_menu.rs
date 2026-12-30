use serde::Serialize;

// Share the native desktop's translations and Windows UI language detection.
#[allow(dead_code)]
#[path = "../../../crates/rustyrar-native/src/i18n.rs"]
mod i18n;

#[cfg(windows)]
#[path = "../../../crates/rustyrar-shell/src/registration.rs"]
mod shell_registration;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ContextMenuStatus {
    pub supported: bool,
    pub enabled: bool,
    pub executable: Option<String>,
}

/// Archive extensions that get the "RustyRAR" archive submenu in Explorer.
const ARCHIVE_EXTS: [&str; 11] = [
    ".zip", ".rar", ".7z", ".tar", ".gz", ".tgz", ".zst", ".zstd", ".tzst", ".001", ".r00",
];

/// Key name and menu label of the cascading submenu.
const MENU_LABEL: &str = "RustyRAR";

/// Registry key of the "RustyRAR" submenu for one archive extension.
#[cfg(windows)]
fn submenu_key(ext: &str) -> String {
    format!(r"Software\Classes\SystemFileAssociations\{ext}\shell\RustyRAR")
}

/// Helper to register one cascading submenu item under `<parent_key>\shell\<item_key>`.
#[cfg(windows)]
fn write_submenu_item(
    hkcu: &winreg::RegKey,
    parent_key: &str,
    item_key: &str,
    label: &str,
    icon_val: &str,
    command: &str,
) -> Result<(), String> {
    let full = format!(r"{parent_key}\shell\{item_key}");
    let (item, _) = hkcu.create_subkey(&full).map_err(|e| e.to_string())?;
    if command.contains("%*") {
        item.set_value("MultiSelectModel", &"Player").map_err(|e| e.to_string())?;
    }
    item.set_value("MUIVerb", &label).map_err(|e| e.to_string())?;
    item.set_value("Icon", &icon_val).map_err(|e| e.to_string())?;
    let (item_cmd, _) = hkcu
        .create_subkey(format!(r"{full}\command"))
        .map_err(|e| e.to_string())?;
    item_cmd.set_value("", &command).map_err(|e| e.to_string())?;
    Ok(())
}

/// Register the WinRAR-style compression cascading submenu for files (`*`) or folders (`Directory`).
#[cfg(windows)]
fn write_compress_submenu(
    hkcu: &winreg::RegKey,
    menu_key: &str,
    exe_str: &str,
    icon_val: &str,
) -> Result<(), String> {
    let (menu, _) = hkcu
        .create_subkey(menu_key)
        .map_err(|e| format!("registry write error: {e}"))?;
    menu.set_value("MUIVerb", &MENU_LABEL)
        .map_err(|e| e.to_string())?;
    menu.set_value("Icon", &icon_val)
        .map_err(|e| e.to_string())?;
    menu.set_value("SubCommands", &"")
        .map_err(|e| e.to_string())?;

    for (key, label, cmd) in [
        ("01_add", "Add to archive…", format!("\"{exe_str}\" add %*")),
        (
            "02_zip",
            "Compress to ZIP",
            format!("\"{exe_str}\" create --auto-out zip %*"),
        ),
        (
            "03_7z",
            "Compress to 7-Zip (.7z)",
            format!("\"{exe_str}\" create --auto-out 7z %*"),
        ),
        (
            "04_targz",
            "Compress to TAR.GZ",
            format!("\"{exe_str}\" create --auto-out tar.gz %*"),
        ),
    ] {
        write_submenu_item(hkcu, menu_key, key, label, icon_val, &cmd)?;
    }
    Ok(())
}

/// Removes the old flat entries and previous submenu layouts cleanly.
#[cfg(windows)]
fn remove_legacy(hkcu: &winreg::RegKey) {
    let _ = hkcu.delete_subkey_all(r"Software\Classes\*\shell\RustyRAR");
    let _ = hkcu.delete_subkey_all(r"Software\Classes\Directory\shell\RustyRAR");
    let _ = hkcu.delete_subkey_all(r"Software\Classes\*\shell\RustyRAR.Compress");
    let _ = hkcu.delete_subkey_all(r"Software\Classes\Directory\shell\RustyRAR.Compress");
    let _ = hkcu.delete_subkey_all(
        r"Software\Classes\Applications\rustyrar-desktop.exe\shell\RustyRAR.ExtractHere",
    );
    let _ = hkcu.delete_subkey_all(
        r"Software\Classes\Applications\rustyrar-desktop.exe\shell\RustyRAR.ExtractFolder",
    );
    for ext in ARCHIVE_EXTS {
        let _ = hkcu.delete_subkey_all(submenu_key(ext));
        for verb in ["Open", "ExtractHere", "ExtractFolder"] {
            let _ = hkcu.delete_subkey_all(format!(
                r"Software\Classes\SystemFileAssociations\{ext}\shell\RustyRAR.{verb}"
            ));
        }
    }
}

#[cfg(windows)]
pub fn status() -> ContextMenuStatus {
    use winreg::RegKey;
    use winreg::enums::HKEY_CURRENT_USER;

    let hkcu = RegKey::predef(HKEY_CURRENT_USER);
    let enabled = hkcu.open_subkey(submenu_key(".zip")).is_ok()
        || hkcu.open_subkey(r"Software\Classes\*\shell\RustyRAR").is_ok()
        || hkcu
            .open_subkey(r"Software\Classes\Directory\shell\RustyRAR")
            .is_ok()
        || hkcu
            .open_subkey(r"Software\Classes\*\shell\RustyRAR.Compress")
            .is_ok();
    let executable = std::env::current_exe()
        .ok()
        .map(|p| p.to_string_lossy().into_owned());

    ContextMenuStatus {
        supported: true,
        enabled,
        executable,
    }
}

#[cfg(windows)]
pub fn set_enabled(enable: bool) -> Result<ContextMenuStatus, String> {
    use winreg::RegKey;
    use winreg::enums::HKEY_CURRENT_USER;

    let hkcu = RegKey::predef(HKEY_CURRENT_USER);

    if !enable {
        shell_registration::unregister(&hkcu);
        remove_legacy(&hkcu);
        let _ = hkcu.delete_subkey_all(r"Software\Classes\Applications\rustyrar-desktop.exe");
        return Ok(status());
    }

    let exe_path = std::env::current_exe()
        .map_err(|e| format!("unable to resolve current executable: {e}"))?;
    let exe_str = exe_path.to_string_lossy().into_owned();
    let icon_val = format!("{exe_str},0");
    let language = i18n::Language::detect();
    let dynamic_folder = shell_registration::register(&hkcu, &exe_path, language.code())?;
    if !dynamic_folder {
        shell_registration::unregister(&hkcu);
    }

    // Clear previous flat and older submenu keys first so entries never duplicate.
    remove_legacy(&hkcu);

    // WinRAR-style cascading "RustyRAR" submenu on files and folders.
    write_compress_submenu(&hkcu, r"Software\Classes\*\shell\RustyRAR", &exe_str, &icon_val)?;
    write_compress_submenu(
        &hkcu,
        r"Software\Classes\Directory\shell\RustyRAR",
        &exe_str,
        &icon_val,
    )?;

    // Register in Windows "Open with..." menu for supported archive extensions.
    let (app_key, _) = hkcu
        .create_subkey(r"Software\Classes\Applications\rustyrar-desktop.exe")
        .map_err(|e| e.to_string())?;
    app_key
        .set_value("FriendlyAppName", &"RustyRAR")
        .map_err(|e| e.to_string())?;
    let (app_icon, _) = hkcu
        .create_subkey(r"Software\Classes\Applications\rustyrar-desktop.exe\DefaultIcon")
        .map_err(|e| e.to_string())?;
    app_icon.set_value("", &icon_val).map_err(|e| e.to_string())?;
    let (app_cmd, _) = hkcu
        .create_subkey(r"Software\Classes\Applications\rustyrar-desktop.exe\shell\open\command")
        .map_err(|e| e.to_string())?;
    app_cmd
        .set_value("", &format!("\"{exe_str}\" \"%1\""))
        .map_err(|e| e.to_string())?;
    let (supported, _) = hkcu
        .create_subkey(r"Software\Classes\Applications\rustyrar-desktop.exe\SupportedTypes")
        .map_err(|e| e.to_string())?;
    for ext in ARCHIVE_EXTS {
        supported.set_value(ext, &"").map_err(|e| e.to_string())?;
    }

    // Same subkey name "RustyRAR" on archive extensions so Explorer deduplicates with `*`.
    for ext in ARCHIVE_EXTS {
        let menu_key = submenu_key(ext);
        let (menu, _) = hkcu
            .create_subkey(&menu_key)
            .map_err(|e| format!("registry write error: {e}"))?;
        menu.set_value("MUIVerb", &MENU_LABEL)
            .map_err(|e| e.to_string())?;
        menu.set_value("Icon", &icon_val)
            .map_err(|e| e.to_string())?;
        menu.set_value("SubCommands", &"")
            .map_err(|e| e.to_string())?;

        for (key, label, cmd) in [
            ("01_open", "Open with RustyRAR", format!("\"{exe_str}\" \"%1\"")),
            (
                "02_extract_here",
                "Extract Here",
                format!("\"{exe_str}\" extract --here \"%1\""),
            ),
            (
                "03_extract_folder",
                "Extract to Folder",
                format!("\"{exe_str}\" extract --to-folder \"%1\""),
            ),
            (
                "04_smart_extract",
                "Smart Extract",
                format!("\"{exe_str}\" extract --smart \"%1\""),
            ),
            ("05_add", "Add to archive…", format!("\"{exe_str}\" add %*")),
        ] {
            write_submenu_item(&hkcu, &menu_key, key, i18n::tr(language, label), &icon_val, &cmd)?;
            if dynamic_folder && key == "03_extract_folder" {
                shell_registration::attach(&hkcu, &format!(r"{menu_key}\shell\{key}"))?;
            }
        }
    }

    Ok(status())
}

#[cfg(not(windows))]
pub fn status() -> ContextMenuStatus {
    ContextMenuStatus {
        supported: false,
        enabled: false,
        executable: None,
    }
}

#[cfg(not(windows))]
pub fn set_enabled(_enable: bool) -> Result<ContextMenuStatus, String> {
    Err("Windows Explorer context menu integration is available only on Windows.".to_owned())
}
