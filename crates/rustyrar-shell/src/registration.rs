use std::path::Path;
use winreg::RegKey;

pub const CLSID: &str = "{C805BCE1-7A91-4F84-9131-6BB667808F42}";
const CLASS_KEY: &str = r"Software\Classes\CLSID\{C805BCE1-7A91-4F84-9131-6BB667808F42}";

/// Register the optional Explorer command DLL next to the desktop executable.
pub fn register(hkcu: &RegKey, exe: &Path, language: &str) -> Result<bool, String> {
    let dll = exe.with_file_name("rustyrar_shell.dll");
    if !dll.is_file() {
        return Ok(false);
    }
    let (key, _) = hkcu
        .create_subkey(format!(r"{CLASS_KEY}\InprocServer32"))
        .map_err(|e| e.to_string())?;
    key.set_value("", &dll.to_string_lossy().as_ref())
        .map_err(|e| e.to_string())?;
    key.set_value("ThreadingModel", &"Apartment")
        .map_err(|e| e.to_string())?;
    let (settings, _) = hkcu
        .create_subkey(r"Software\RustyRAR")
        .map_err(|e| e.to_string())?;
    settings
        .set_value("MenuLanguage", &language)
        .map_err(|e| e.to_string())?;
    Ok(true)
}

pub fn attach(hkcu: &RegKey, item_key: &str) -> Result<(), String> {
    let key = hkcu
        .open_subkey_with_flags(item_key, winreg::enums::KEY_SET_VALUE)
        .map_err(|e| e.to_string())?;
    let _ = key.delete_value("MUIVerb");
    key.set_value("ExplorerCommandHandler", &CLSID)
        .map_err(|e| e.to_string())
}

pub fn unregister(hkcu: &RegKey) {
    let _ = hkcu.delete_subkey_all(CLASS_KEY);
    if let Ok(key) = hkcu.open_subkey_with_flags(r"Software\RustyRAR", winreg::enums::KEY_SET_VALUE)
    {
        let _ = key.delete_value("MenuLanguage");
    }
}
