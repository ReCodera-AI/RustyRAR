param(
    [Parameter(Mandatory = $false)]
    [string]$DevCachePath = "",
    [switch]$Rebuild,
    [switch]$TypeCheck,
    [switch]$DryRun
)

$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"

$ProjectRoot = $PSScriptRoot
$DesktopDir = Join-Path $ProjectRoot "desktop"
$NodeModulesLink = Join-Path $DesktopDir "node_modules"

function Resolve-DevCache {
    param([string]$Explicit)

    if (-not [string]::IsNullOrWhiteSpace($Explicit)) {
        return (Resolve-Path -LiteralPath $Explicit).Path
    }
    if (-not [string]::IsNullOrWhiteSpace($env:DEV_CACHE_DIR) -and (Test-Path -LiteralPath $env:DEV_CACHE_DIR)) {
        return (Resolve-Path -LiteralPath $env:DEV_CACHE_DIR).Path
    }

    # Dynamically discover a shared DevCache folder in ancestor directories without hardcoding paths.
    $probe = $ProjectRoot
    for ($i = 0; $i -lt 5; $i++) {
        $parent = Split-Path -Path $probe -Parent
        if ([string]::IsNullOrWhiteSpace($parent) -or $parent -eq $probe) { break }
        foreach ($name in @("DevCache", "dev_cache")) {
            $cand = Join-Path $parent $name
            if (Test-Path -LiteralPath $cand -PathType Container) {
                return (Resolve-Path -LiteralPath $cand).Path
            }
        }
        $probe = $parent
    }

    $entered = Read-Host "DevCache directory not detected automatically. Please enter your DevCache path"
    if ([string]::IsNullOrWhiteSpace($entered) -or -not (Test-Path -LiteralPath $entered -PathType Container)) {
        throw "Valid DevCache directory is required to run RustyRAR locally."
    }
    return (Resolve-Path -LiteralPath $entered).Path
}

function Test-RustNeedsBuild {
    param([string]$ExePath)
    if (-not (Test-Path -LiteralPath $ExePath)) { return $true }
    $exeTime = (Get-Item -LiteralPath $ExePath).LastWriteTimeUtc
    $watchPaths = @(
        (Join-Path $ProjectRoot "Cargo.toml"),
        (Join-Path $ProjectRoot "Cargo.lock"),
        (Join-Path $ProjectRoot "crates"),
        (Join-Path $DesktopDir "src-tauri")
    )
    foreach ($wp in $watchPaths) {
        if (-not (Test-Path -LiteralPath $wp)) { continue }
        $item = Get-Item -LiteralPath $wp
        if (-not $item.PSIsContainer) {
            if ($item.LastWriteTimeUtc -gt $exeTime) { return $true }
        } else {
            $newer = Get-ChildItem -LiteralPath $wp -Recurse -File -Include "*.rs", "*.toml", "*.json", "*.ico", "*.png" -ErrorAction SilentlyContinue |
                Where-Object { $_.LastWriteTimeUtc -gt $exeTime } |
                Select-Object -First 1
            if ($newer) { return $true }
        }
    }
    return $false
}

function Remove-TempJunction {
    param([string]$LinkPath)
    if (Test-Path -LiteralPath $LinkPath) {
        $item = Get-Item -LiteralPath $LinkPath -Force
        if ($item.Attributes -band [System.IO.FileAttributes]::ReparsePoint) {
            # Deletes ONLY the junction link; never touches the target inside DevCache.
            [System.IO.Directory]::Delete($LinkPath, $false)
        }
    }
}

$DevCache = Resolve-DevCache -Explicit $DevCachePath
$RustTargetDir = Join-Path $DevCache "rust\target-rustyrar"
$NodeProjectDir = Join-Path $DevCache "node\rustyrar"
$CachedNodeModules = Join-Path $NodeProjectDir "node_modules"
$ViteCacheDir = Join-Path $NodeProjectDir "vite-cache"
$NpmCacheDir = Join-Path $DevCache "node\npm-cache"
$NodeCompileCache = Join-Path $DevCache "node\node-compile-cache"

New-Item -ItemType Directory -Path $RustTargetDir -Force | Out-Null
New-Item -ItemType Directory -Path $NodeProjectDir -Force | Out-Null
New-Item -ItemType Directory -Path $ViteCacheDir -Force | Out-Null
New-Item -ItemType Directory -Path $NpmCacheDir -Force | Out-Null
New-Item -ItemType Directory -Path $NodeCompileCache -Force | Out-Null

$env:CARGO_TARGET_DIR = $RustTargetDir
$env:npm_config_cache = $NpmCacheDir
$env:NODE_COMPILE_CACHE = $NodeCompileCache
$env:VITE_CACHE_DIR = $ViteCacheDir

Write-Host "[RustyRAR] DevCache linked successfully." -ForegroundColor Cyan

$createdJunction = $false
$viteProc = $null

try {
    # Attach node_modules via a zero-copy temporary NTFS junction into DevCache
    if (-not (Test-Path -LiteralPath $NodeModulesLink)) {
        if (-not (Test-Path -LiteralPath $CachedNodeModules)) {
            New-Item -ItemType Directory -Path $CachedNodeModules -Force | Out-Null
        }
        $mk = cmd.exe /c "mklink /J `"$NodeModulesLink`" `"$CachedNodeModules`"" 2>&1
        if ($LASTEXITCODE -ne 0) {
            throw "Failed to link node_modules from DevCache: $mk"
        }
        $createdJunction = $true
    }

    $viteBin = Join-Path $NodeModulesLink "vite\bin\vite.js"
    if (-not (Test-Path -LiteralPath $viteBin)) {
        Write-Host "[RustyRAR] Installing frontend dependencies into DevCache..." -ForegroundColor Yellow
        Push-Location -LiteralPath $DesktopDir
        try {
            npm ci
            if ($LASTEXITCODE -ne 0) { throw "npm ci failed." }
        } finally {
            Pop-Location
        }
    }

    if ($TypeCheck) {
        Write-Host "[RustyRAR] Running TypeScript typecheck..." -ForegroundColor Cyan
        Push-Location -LiteralPath $DesktopDir
        try {
            & node (Join-Path $NodeModulesLink "typescript\bin\tsc") --noEmit
            if ($LASTEXITCODE -ne 0) { throw "TypeScript typecheck failed." }
        } finally {
            Pop-Location
        }
    }

    $debugExe = Join-Path $RustTargetDir "debug\rustyrar-desktop.exe"
    if ($Rebuild -or (Test-RustNeedsBuild -ExePath $debugExe)) {
        Write-Host "[RustyRAR] Compiling fast local dev binary in DevCache..." -ForegroundColor Cyan
        Push-Location -LiteralPath $ProjectRoot
        try {
            cargo build --no-default-features -p rustyrar-desktop
            if ($LASTEXITCODE -ne 0) { throw "Cargo dev build failed." }
        } finally {
            Pop-Location
        }
    } else {
        Write-Host "[RustyRAR] Dev binary is up to date — skipping Cargo compile." -ForegroundColor Green
    }

    if ($DryRun) {
        Write-Host "[RustyRAR] DryRun check passed (TypeCheck + Dev binary ready)." -ForegroundColor Green
        return
    }

    Write-Host "[RustyRAR] Starting Vite dev server (http://localhost:1420)..." -ForegroundColor Cyan
    $viteProc = Start-Process -FilePath "node" `
        -ArgumentList @("`"$viteBin`"", "--port", "1420", "--strictPort") `
        -WorkingDirectory $DesktopDir `
        -WindowStyle Hidden `
        -PassThru

    # Wait until Vite is serving on port 1420
    $ready = $false
    for ($i = 0; $i -lt 60; $i++) {
        if ($viteProc.HasExited) {
            throw "Vite dev server exited unexpectedly (exit code $($viteProc.ExitCode))."
        }
        try {
            $resp = Invoke-WebRequest -Uri "http://localhost:1420" -UseBasicParsing -TimeoutSec 1 -ErrorAction Stop
            if ($resp.StatusCode -eq 200) {
                $ready = $true
                break
            }
        } catch {
            Start-Sleep -Milliseconds 250
        }
    }
    if (-not $ready) {
        throw "Timed out waiting for Vite dev server on http://localhost:1420."
    }

    Write-Host "[RustyRAR] Launching RustyRAR (local dev preview)..." -ForegroundColor Green
    $appProc = Start-Process -FilePath $debugExe -PassThru
    $appProc.WaitForExit()
    Write-Host "[RustyRAR] Application closed. Cleaning up local session..." -ForegroundColor Cyan
} finally {
    if ($viteProc -and -not $viteProc.HasExited) {
        try {
            taskkill /PID $viteProc.Id /T /F 2>$null | Out-Null
        } catch {}
    }
    if ($createdJunction) {
        Remove-TempJunction -LinkPath $NodeModulesLink
    }
}
