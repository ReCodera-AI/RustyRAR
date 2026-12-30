$ErrorActionPreference = "Stop"

# NSIS can launch 32-bit PowerShell. Explorer loads the x64 COM server.
$hkcu = [Microsoft.Win32.RegistryKey]::OpenBaseKey('CurrentUser', 'Registry64')
$legacy = [Microsoft.Win32.RegistryKey]::OpenBaseKey('CurrentUser', 'Registry32')
$legacy.DeleteSubKeyTree('Software\Classes\CLSID\{C805BCE1-7A91-4F84-9131-6BB667808F42}', $false)
$legacy.Dispose()
$subKeys = @(
    "Software\Classes\*\shell\RustyRAR",
    "Software\Classes\Directory\shell\RustyRAR",
    "Software\Classes\*\shell\RustyRAR.Compress",
    "Software\Classes\Directory\shell\RustyRAR.Compress",
    "Software\Classes\*\shell\RustyRAR",
    "Software\Classes\Directory\shell\RustyRAR",
    "Software\Classes\CLSID\{C805BCE1-7A91-4F84-9131-6BB667808F42}",
    "Software\Classes\Applications\rustyrar-desktop.exe"
)

foreach ($ext in @(".zip", ".rar", ".7z", ".tar", ".gz", ".tgz", ".zst", ".zstd", ".tzst", ".001", ".r00")) {
    # File type of this extension, and its "Open with" offer
    $subKeys += "Software\Classes\RustyRAR$ext"
    try {
        $offer = $hkcu.OpenSubKey("Software\Classes\$ext\OpenWithProgids", $true)
        if ($offer) {
            $offer.DeleteValue("RustyRAR$ext", $false)
            $offer.Dispose()
        }
    } catch { }
    # Current layout: one "RustyRAR" submenu per extension
    $subKeys += "Software\Classes\SystemFileAssociations\$ext\shell\RustyRAR"
    # Older layout: three flat entries per extension
    $subKeys += "Software\Classes\SystemFileAssociations\$ext\shell\RustyRAR.Open"
    $subKeys += "Software\Classes\SystemFileAssociations\$ext\shell\RustyRAR.ExtractHere"
    $subKeys += "Software\Classes\SystemFileAssociations\$ext\shell\RustyRAR.ExtractFolder"
}

# Default apps entry
$subKeys += "Software\RustyRAR\Capabilities"
try {
    $settings = $hkcu.OpenSubKey("Software\RustyRAR", $true)
    if ($settings) {
        $settings.DeleteValue("MenuLanguage", $false)
        $settings.Dispose()
    }
    $registered = $hkcu.OpenSubKey("Software\RegisteredApplications", $true)
    if ($registered) {
        $registered.DeleteValue("RustyRAR", $false)
        $registered.Dispose()
    }
} catch { }

foreach ($k in $subKeys) {
    $hkcu.DeleteSubKeyTree($k, $false)
}

Write-Host "Removed RustyRAR per-user Explorer context menu entries from HKCU."
