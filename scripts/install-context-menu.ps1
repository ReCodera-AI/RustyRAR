param(
    [Parameter(Mandatory = $false)]
    [string]$ExecutablePath = ""
)

$ErrorActionPreference = "Stop"

if ([string]::IsNullOrWhiteSpace($ExecutablePath)) {
    $candidates = @(
        (Join-Path $PSScriptRoot "..\rustyrar-desktop.exe"),
        (Join-Path $PSScriptRoot "..\target\release\rustyrar-desktop.exe"),
        (Join-Path $PSScriptRoot "..\target\debug\rustyrar-desktop.exe"),
        (Join-Path $PSScriptRoot "..\target\release\rustyrar.exe"),
        (Join-Path $PSScriptRoot "..\target\debug\rustyrar.exe")
    )
    foreach ($c in $candidates) {
        if (Test-Path -LiteralPath $c) {
            $ExecutablePath = (Resolve-Path -LiteralPath $c).Path
            break
        }
    }
}

if ([string]::IsNullOrWhiteSpace($ExecutablePath) -or -not (Test-Path -LiteralPath $ExecutablePath)) {
    throw "RustyRAR executable not found. Build the project first or pass -ExecutablePath."
}

$hkcu = [Microsoft.Win32.Registry]::CurrentUser
$icon = "$ExecutablePath,0"
$extensions = @(".zip", ".rar", ".7z", ".tar", ".gz", ".tgz", ".zst", ".zstd", ".tzst")

# Menu item inside a cascading submenu: Explorer reads the label from MUIVerb.
function Set-SubMenuItem([string]$subKey, [string]$label, [string]$cmd) {
    $key = $hkcu.CreateSubKey($subKey, $true)
    $key.SetValue("MUIVerb", $label)
    $key.SetValue("Icon", $icon)
    $key.Dispose()

    $cmdKey = $hkcu.CreateSubKey("$subKey\command", $true)
    $cmdKey.SetValue("", $cmd)
    $cmdKey.Dispose()
}

function Register-CompressSubMenu([string]$menuKey) {
    $menu = $hkcu.CreateSubKey($menuKey, $true)
    $menu.SetValue("MUIVerb", "RustyRAR")
    $menu.SetValue("Icon", $icon)
    $menu.SetValue("SubCommands", "")
    $menu.Dispose()

    Set-SubMenuItem "$menuKey\shell\01_add" "Add to archive…" "`"$ExecutablePath`" add `"%1`""
    Set-SubMenuItem "$menuKey\shell\02_zip" "Compress to ZIP" "`"$ExecutablePath`" create --auto-out zip `"%1`""
    Set-SubMenuItem "$menuKey\shell\03_7z" "Compress to 7-Zip (.7z)" "`"$ExecutablePath`" create --auto-out 7z `"%1`""
    Set-SubMenuItem "$menuKey\shell\04_targz" "Compress to TAR.GZ" "`"$ExecutablePath`" create --auto-out tar.gz `"%1`""
}

# Remove previous flat and older submenu entries so items never duplicate.
$legacyKeys = @(
    "Software\Classes\*\shell\RustyRAR",
    "Software\Classes\Directory\shell\RustyRAR",
    "Software\Classes\*\shell\RustyRAR.Compress",
    "Software\Classes\Directory\shell\RustyRAR.Compress",
    "Software\Classes\Applications\rustyrar-desktop.exe\shell\RustyRAR.ExtractHere",
    "Software\Classes\Applications\rustyrar-desktop.exe\shell\RustyRAR.ExtractFolder"
)
foreach ($ext in $extensions) {
    $legacyKeys += "Software\Classes\SystemFileAssociations\$ext\shell\RustyRAR"
    $legacyKeys += "Software\Classes\SystemFileAssociations\$ext\shell\RustyRAR.Open"
    $legacyKeys += "Software\Classes\SystemFileAssociations\$ext\shell\RustyRAR.ExtractHere"
    $legacyKeys += "Software\Classes\SystemFileAssociations\$ext\shell\RustyRAR.ExtractFolder"
}
foreach ($k in $legacyKeys) {
    $hkcu.DeleteSubKeyTree($k, $false)
}

# WinRAR-style cascading "RustyRAR" submenu on files and folders.
Register-CompressSubMenu "Software\Classes\*\shell\RustyRAR"
Register-CompressSubMenu "Software\Classes\Directory\shell\RustyRAR"

# Register in Windows native "Open with..." dialog for archive extensions.
$appKey = $hkcu.CreateSubKey("Software\Classes\Applications\rustyrar-desktop.exe", $true)
$appKey.SetValue("FriendlyAppName", "RustyRAR")
$appKey.Dispose()
$appIcon = $hkcu.CreateSubKey("Software\Classes\Applications\rustyrar-desktop.exe\DefaultIcon", $true)
$appIcon.SetValue("", $icon)
$appIcon.Dispose()
$appCmd = $hkcu.CreateSubKey("Software\Classes\Applications\rustyrar-desktop.exe\shell\open\command", $true)
$appCmd.SetValue("", "`"$ExecutablePath`" `"%1`"")
$appCmd.Dispose()
$supKey = $hkcu.CreateSubKey("Software\Classes\Applications\rustyrar-desktop.exe\SupportedTypes", $true)

# Cascading "RustyRAR" submenu on archive extensions (same key name avoids duplication with *).
foreach ($ext in $extensions) {
    $supKey.SetValue($ext, "")
    $menuKey = "Software\Classes\SystemFileAssociations\$ext\shell\RustyRAR"
    $menu = $hkcu.CreateSubKey($menuKey, $true)
    $menu.SetValue("MUIVerb", "RustyRAR")
    $menu.SetValue("Icon", $icon)
    $menu.SetValue("SubCommands", "")
    $menu.Dispose()

    Set-SubMenuItem "$menuKey\shell\01_open" "Open with RustyRAR" "`"$ExecutablePath`" `"%1`""
    Set-SubMenuItem "$menuKey\shell\02_extract_here" "Extract Here" "`"$ExecutablePath`" extract --here `"%1`""
    Set-SubMenuItem "$menuKey\shell\03_extract_folder" "Extract to Folder" "`"$ExecutablePath`" extract --to-folder `"%1`""
    Set-SubMenuItem "$menuKey\shell\04_smart_extract" "Smart Extract" "`"$ExecutablePath`" extract --smart `"%1`""
    Set-SubMenuItem "$menuKey\shell\05_add" "Add to archive…" "`"$ExecutablePath`" add `"%1`""
}
$supKey.Dispose()

Write-Host "Registered the cascading RustyRAR submenu and Open With entries under HKCU using $ExecutablePath"
