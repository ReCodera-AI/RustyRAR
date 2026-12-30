# Local Windows 11 builds only. Elevate only the unsigned MSIX registration.
$ErrorActionPreference = 'Stop'
if ([Environment]::OSVersion.Version.Build -lt 22000) { return }
$dir = Split-Path -Parent $PSScriptRoot
$package = Join-Path $dir 'RustyRAR.ShellExtension.msix'
$existing = Get-AppxPackage -Name RustyRAR.ShellExtension
if ($existing -and $existing.Status -eq 'Ok' -and [version]$existing.Version -ge [version]'1.0.0.1' -and
    $existing.EffectiveExternalLocation.Path -eq $dir) { return }
$literalPackage = $package.Replace("'", "''")
$literalDir = $dir.Replace("'", "''")
$command = "Add-AppxPackage -Path '$literalPackage' -ExternalLocation '$literalDir' -AllowUnsigned -ErrorAction Stop"
$process = Start-Process -FilePath "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe" -ArgumentList "-NoProfile -Command `"$command`"" -Verb RunAs -WindowStyle Hidden -Wait -PassThru
if ($process.ExitCode) { throw 'Windows 11 registration failed. The classic menu is still available.' }
