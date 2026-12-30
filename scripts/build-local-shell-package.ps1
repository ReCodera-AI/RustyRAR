# Build the local Windows 11 test package. Do not publish unsigned packages.
param([switch]$Register)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$tool = Get-ChildItem "${env:ProgramFiles(x86)}\Windows Kits\10\bin\*\x64\makeappx.exe" |
    Sort-Object { [version]$_.Directory.Parent.Name } -Descending | Select-Object -First 1
if (!$tool) { throw 'Install the Windows SDK with MakeAppx first.' }
$out = Join-Path $root 'target\release'
New-Item -ItemType Directory -Force -Path $out | Out-Null
$package = Join-Path $out 'RustyRAR.ShellExtension.msix'
& $tool.FullName pack /d "$PSScriptRoot\shell-package" /p $package /nv /o
if ($LASTEXITCODE) { throw 'MakeAppx failed.' }
if (!$Register) { return }
$principal = [Security.Principal.WindowsPrincipal]::new([Security.Principal.WindowsIdentity]::GetCurrent())
if (!$principal.IsInRole('Administrator')) { throw 'Run -Register from elevated PowerShell for this unsigned test package.' }
$dir = [Microsoft.Win32.Registry]::CurrentUser.OpenSubKey('Software\Microsoft\Windows\CurrentVersion\Uninstall\RustyRAR').GetValue('InstallLocation')
foreach ($name in 'rustyrar-desktop.exe','rustyrar_shell.dll') {
    if (!(Test-Path -LiteralPath (Join-Path $dir $name) -PathType Leaf)) { throw "Missing $name in $dir" }
}
Copy-Item -LiteralPath "$root\desktop\src-tauri\icons\128x128.png" -Destination "$dir\RustyRAR.png" -Force
Add-AppxPackage -Path $package -ExternalLocation $dir -AllowUnsigned
Get-AppxPackage -Name RustyRAR.ShellExtension | Select-Object Name, Status, PackageFullName
