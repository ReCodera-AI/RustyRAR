<p align="center"><img src=".github/assets/logo.png" width="104" alt="RustyRAR logo"></p>

<h1 align="center">RustyRAR</h1>

<p align="center"><b>Fast, memory-safe, multi-threaded desktop archive manager.</b><br>
Written in Rust with Tauri v2 for Windows — zero ads, zero missing DLL crashes, zero background PowerShell.<br>
<sub>Version <code>v0.3.19</code> · Build <code>26123002</code> · 12 Languages including Arabic and Persian (RTL)</sub></p>

<p align="center">
  <a href="https://github.com/ReCodera-AI/RustyRAR/releases/latest"><img src="https://img.shields.io/github/v/release/ReCodera-AI/RustyRAR?label=version&color=c2410c" alt="Latest release"></a>
  <img src="https://img.shields.io/badge/build-26123002-c2410c" alt="Build 26123002">
  <a href="https://github.com/ReCodera-AI/RustyRAR/releases"><img src="https://img.shields.io/github/downloads/ReCodera-AI/RustyRAR/total?label=downloads&color=c2410c" alt="Total downloads"></a>
  <a href="https://github.com/ReCodera-AI/RustyRAR/stargazers"><img src="https://img.shields.io/github/stars/ReCodera-AI/RustyRAR?style=flat&label=stars&color=c2410c" alt="GitHub stars"></a>
  <img src="https://img.shields.io/badge/Windows-10%20%7C%2011-c2410c" alt="Windows 10 and 11">
  <img src="https://img.shields.io/badge/Rust-Tauri%20v2-c2410c" alt="Built with Rust and Tauri v2">
  <img src="https://img.shields.io/badge/license-MIT-c2410c" alt="MIT license">
</p>

> [!NOTE]
> **Independent Community Fork Notice:** This repository is a personal fork and independent evolution of the original open-source project [**Sujalx77/Rustyrar**](https://github.com/Sujalx77/Rustyrar). We are **not affiliated with, endorsed by, or connected to the original developers** — this edition reflects a personal development and customization from our own perspective of that awesome project.

<p align="center">
  <img src=".github/assets/cover.png" alt="RustyRAR — Fast, memory-safe, multi-threaded desktop archive manager">
</p>

<p align="center">
  <img src=".github/assets/hero.png" alt="RustyRAR Welcome interface with Hard Refresh, Language switcher, Theme toggle, split quick action bar, and modern title bar">
</p>

## Version 0.3.19 · Build 26123002

The Windows portable edition adds Polish (Polski), preview, delete and find actions. Use Ctrl+L to edit the address, Enter to navigate and Escape to cancel. Click the location history arrow for recent paths. Breadcrumbs remain available.

Delete applies only to single, unencrypted ZIP archives. Confirm the selected entries and their descendants before removal. The original archive is preserved as a sibling .zip.bak file. Move that backup before another deletion.

## Version 0.3.19 · Build 26123001

The portable Windows edition retains the customized Tauri interface, Smart Extract, recent archives, and optional Rar.exe integration.

- Create split archives, add dropped files to ZIP and 7z archives, and configure the countdown after successful standalone jobs.
- Read legacy ZIP filenames, preserve Persian text in search and extraction, and select فارسی in the language menu.
- Include the optional native desktop from [upstream](https://github.com/Sujalx77/Rustyrar/tree/4a44dc9) with [Chinese translation changes](https://github.com/Sujalx77/Rustyrar/pull/85), Linux file manager integration, and macOS Finder support.
- Build the optional native desktop separately using crates/rustyrar-native/Cargo.toml and a separate target directory. The native and Tauri binaries share a filename. On macOS, use bash macos/build-app.sh for Tauri or bash macos/build-native.sh --universal for the native Finder integration.


## Complete Changelog & Differences vs. Original Upstream (`Sujalx77/Rustyrar`)

Below is the full point-by-point list of every enhancement, upstream core merge, UI/UX redesign, fix, and engineering improvement implemented in this **ReCodera-AI / RustyRAR** edition (`v0.3.9 · Build 26122402`) compared to the original upstream project:

### Build `26122402` Additions
- **WinRAR-style Cascading Windows Explorer Submenu** for files, folders, and archives (per-user `HKCU`, no admin required, cleanly deduplicated via shared `RustyRAR` subkey):
  - Right-click any file or folder -> **RustyRAR ▸** (`Add to archive…`, `Compress to ZIP`, `Compress to 7-Zip (.7z)`, `Compress to TAR.GZ`).
  - Right-click any supported archive (`.zip`, `.rar`, `.7z`, `.tar`, `.gz`, `.tgz`, `.zst`, `.zstd`, `.tzst`) -> **RustyRAR ▸** (`Open with RustyRAR`, `Extract Here`, `Extract to Folder`, `Smart Extract`, `Add to archive…`).
  - Auto-uniquing archive output names (`<name> (2).ext`, etc.) so direct context-menu compression never silently overwrites existing archives.
- **Full `zh-Hans` & `zh-Hant` UI Localization**: Expanded both Simplified and Traditional Chinese translation dictionaries to achieve full parity across menus, tooltips, dialogs, context menus, Welcome view, and Settings.
- **macOS Finder Sync Extension (`macos/`)**: Adapted upstream `FinderSync.swift`, `Info.plist`, `FinderSync.entitlements`, and `build-app.sh` for our Tauri v2 workspace with English actions matching our CLI (`--here`, `--to-folder`, `--smart`, `add`, `create --auto-out zip`).
- **Manual Multi-Platform Release Workflow (`.github/workflows/release.yml`)**: Added `workflow_dispatch` GitHub Actions workflow for building Windows, macOS (`.dmg` with Finder Sync Extension), and Linux (`.tar.gz`) artifacts on demand.
- **Windows 32-bit (`x86`) & 64-bit (`x64`) Installer Support**: Parameterized `scripts/installer.nsi`, fixed UnRAR `stdcall` (`extern "system"`) callback compatibility for `i686-pc-windows-msvc`, and shipped both `x32` and `x64` NSIS installers alongside the Portable `x64` EXE and `AMD64` bundle.
- **Added Independent Edition Notice** directly above the README cover banner clarifying our independent relationship to the original `Sujalx77/Rustyrar` project.

### Architecture, Stability & Zero-Crash Runtime
- **Kept the Tauri v2 + React desktop UI** from `v0.3.1` instead of switching to the upstream `eframe`/`egui` rewrite introduced in `v0.3.2`, preserving the modern web-grade interface, tables, tooltips, and animations.
- **Eliminated `WebView2Loader.dll` and `libwinpthread-1.dll` launch crashes** by building with MSVC (`x86_64-pc-windows-msvc`) and statically linking `WebView2LoaderStatic.lib`.
- **Added multi-stage WebView2 runtime fallback** at startup: bundled `webview2\` next to the executable -> per-user `%LOCALAPPDATA%\Programs\rustyrar-webview2` -> Evergreen system/user WebView2 Runtime -> Microsoft Edge browser binaries.
- **Replaced background `powershell.exe` updater calls** with native Windows **WinHTTP (`winhttp.dll`)** HTTPS requests and direct installer launch (zero PowerShell popups or subprocess overhead), including the custom Build ID (`Build 26122402`) in the WinHTTP `User-Agent`.
- **Added Windows startup panic hook and crash logging** writing detailed backtraces to `%LOCALAPPDATA%\RustyRAR\crash.log` with clear native message dialogs on startup errors.
- **Added optional external `Rar.exe` integration** allowing `.rar` archive creation (including password encryption) via a user-configured or auto-detected WinRAR `Rar.exe`, without bundling proprietary binaries.

### Upstream Core Merges (`v0.3.2` – `v0.3.9`)
- **Synced version numbering to `v0.3.9`** across Cargo workspace, `desktop/package.json`, `tauri.conf.json`, and documentation, alongside a dedicated **Build ID (`26122402`)**.
- **Ported upstream `v0.3.7` core fixes**: cooperative cancel responsiveness, 7-Zip progress tracking and timestamps, RAR DOS date/time decoding, and BandiZip-style **Smart Extract** logic.
- **Merged upstream `v0.3.9` performance upgrades**: streaming RAR extraction (`unrar_sys = "0.5"` with `stream_callback`) and per-worker ZIP handle reuse (`map_init` in `zip_fmt.rs`).
- **Expanded Windows Explorer integration** with a unified per-user (`HKCU`, no admin required) **RustyRAR** right-click submenu (`Open with RustyRAR`, `Extract Here`, `Extract to Folder`), **Compress with RustyRAR**, legacy flat-entry cleanup, and native **Open with…** registration.
- **Enhanced standalone extraction box** with elapsed time, ETA, live speed, Background/Pause/Resume/Cancel controls, and automatic close countdown upon completion.

### UI/UX Redesign, Title Bar, Toolbar & Dialogs
- **Set Dark Theme as the default** on startup, alongside **Light (Classic)** and **Soft Gray** themes.
- **Redesigned the Title Bar** with a subtle elevated gradient, a larger frameless brand logo (`26px`) with `v0.3.9` pill (tooltip showing `Build 26122402`), explorer navigation arrows, and centered `Filter entries` (`Ctrl+F`) search box.
- **Removed duplicate Settings gear from the Title Bar** and replaced it with a **Language switcher (`Globe`)** icon plus a **Hard Refresh (`RefreshCw`, `Alt+Shift+R`)** icon alongside the **Theme** toggle.
- **Upgraded Window Controls** (`Minimize`, `Maximize`/`Restore`, `Close`) with crisp custom SVG icons, tooltips, and theme-adaptive red hover styling on `Close`.
- **Unified Top Menu Bar (`Menu`)** combining upstream commands and desktop tools: `File`, `Commands`, `Edit`, `Tools`, `View`, `Options` (including `Language:` submenu), and `Help`.
- **Added Split Icon-Only Quick Action Bar** (`h-11`, `20–21px` icons, no duplicate `Find` icon): Left group (`Add`, `Open` | `Extract To`, `Smart Extract`, `Test`), Right group (`Info`, `Settings`), each with rich themed tooltips.
- **Built Branded Welcome Screen** featuring a larger frameless `108px` logo with soft drop shadow, quick action cards (`Open Archive`, `Create Archive`, `Browse Downloads`), drag-and-drop zone, Recent Archives card, and capability badges.
- **Added new dialogs**: `About RustyRAR` (with `Build 26122402`), `Archive Information`, and `Keyboard Shortcuts` (including `Hard Refresh` -> `Alt+Shift+R`).
- **Polished all modal dialogs**: vertically centered button labels (`leading-none`), `backdrop-blur-[2px]`, theme-adaptive red hover on dialog `X` close buttons, and properly centered `Close` button in `AboutDialog`.

### Multi-Language Support (10 Languages + Arabic RTL)
- **Added 10 UI languages** matching upstream coverage plus Arabic: `English`, `العربية` (full **RTL** layout mirroring), `Español`, `Türkçe`, `Deutsch`, `Français`, `Português`, `Русский`, `繁體中文`, and `简体中文`.
- **Available in two places** for quick access: the Title Bar **Globe** dropdown and **Menu -> Options -> Language:** (plus inside **Settings**).

### Zone-Specific Context Menus, Hard Refresh & Recent Archives Fix
- **Disabled the default WebView2 browser context menu** (`Back / Refresh / Save as / Print / More tools`) everywhere except editable text inputs (`INPUT`, `TEXTAREA`, `[contenteditable="true"]`).
- **Implemented custom zone-specific Radix context menus**:
  - **Top Bar (`TitleBar` & `QuickActionBar`)**: `Hard Refresh`, `Switch Theme`, `Toggle Sidebar`, `Minimize`, `Maximize`/`Restore`, `Settings…`, `About RustyRAR`.
  - **Left Sidebar**: `Welcome Home`, `Open Archive…`, `Create Archive…`, `Toggle Sidebar`, `Clear Recent Archives`, `Hard Refresh`.
  - **Recent Archive items (Sidebar & Welcome)**: `Open Archive`, `Show in Explorer`, `Copy Path`, `Remove from Recent`, `Clear All Recent Archives`.
  - **Main Display / Welcome empty area**: `Open Archive…`, `Create Archive…`, quick `Browse` place, `Clear Recent Archives`, `Hard Refresh`, `Keyboard Shortcuts`, `Settings…`.
  - **Archive & Disk Table**: added `Smart Extract` to archive row menu and a dedicated Display context menu on blank table space.
- **Added Hard Refresh (`Alt+Shift+R`)** button in the Title Bar, `View -> Hard Refresh` menu item, zone context menus, and `ShortcutsDialog`; prunes dead recent archive entries and reloads interface state cleanly.
- **Fixed stuck Recent Archives (`rustyrar-demo.zip` and deleted paths)**:
  - Added Rust backend command `filter_existing_paths_cmd` to automatically prune non-existent archive paths on startup and Hard Refresh.
  - Added explicit `Clear` header buttons in both Sidebar and Welcome cards, inline hover `X` remove buttons per item, item context menu actions, and `Tools -> Clear Recent Archives`.

### Repository, Tooling & Release Hygiene
- **Initialized clean Git history** with atomic conventional commits and added an MIT `LICENSE` file.
- **Added `AGENT.md`** documenting workspace architecture and strict `dev_cache` / `Work_Space` containment policies (no hardcoded machine-specific paths).
- **Added Title Case local dev launchers (`Run.ps1` and `Run.bat`)** linked dynamically to the external `dev_cache` for instant local previews while keeping the repository free of `target/`, `node_modules/`, `dist/`, and `.vite/` artifacts.
- **Refreshed GitHub branding assets**: custom studio `cover.png` placed first, followed by a DPI-aware fresh Welcome `hero.png` screenshot (`1568×1010`).

### Bug Fixes Summary
- Fixed `WebView2Loader.dll` / `libwinpthread-1.dll` missing-DLL startup crashes.
- Fixed background `powershell.exe` spawning during update checks/downloads.
- Fixed stuck/ghost Recent Archives that could not be removed from the UI or `Tools -> Clear Current View`.
- Fixed browser default right-click menu leaking inside the desktop window.
- Fixed password prompt retries, navigation history stack handling, standalone auto-close timing, and Windows context menu registration cleanup.
- Eliminated dead-code compiler warning for `APP_BUILD` in `updater.rs` (zero Rust build warnings).

<div align="center">

### Releases & Downloads

[All Releases](https://github.com/ReCodera-AI/RustyRAR/releases) · [Source Code](https://github.com/ReCodera-AI/RustyRAR)

</div>

> [!IMPORTANT]
> RustyRAR is built with MSVC static `WebView2Loader` linking (eliminating `WebView2Loader.dll` and `libwinpthread-1.dll` launch crashes), supports bundled offline `webview2\` fallback, uses native Windows WinHTTP for updates with zero background PowerShell processes, and integrates cleanly into Windows Explorer under current user (`HKCU`) without requiring administrator privileges.

<table align="center">
  <tr>
    <td align="center" width="25%"><h3>8+</h3>archive formats<br><sub>ZIP, RAR, 7Z, TAR, GZ, ZST</sub></td>
    <td align="center" width="25%"><h3>1 MB</h3>buffered ZIP I/O<br><sub>+ Rayon &amp; multi-threaded Zstd</sub></td>
    <td align="center" width="25%"><h3>AES-256</h3>encrypted archives<br><sub>create &amp; extract safely</sub></td>
    <td align="center" width="25%"><h3>0</h3>ads, popups, or telemetry<br><sub>free and open source</sub></td>
  </tr>
</table>

## Standalone Extraction Box

Right-click any archive in Windows Explorer and choose **RustyRAR -> Extract Here**, **Extract to Folder**, or **Compress with RustyRAR** to launch a compact, WinRAR-style progress box without opening the full window — complete with **Elapsed time**, **Time left (ETA)**, live **Speed**, **Background**, **Pause / Resume**, **Cancel**, and automatic close countdown on completion.

<p align="center">
  <img src=".github/assets/extract-box.png" width="44%" alt="RustyRAR standalone compact extraction progress window">
  &nbsp;&nbsp;
  <img src=".github/assets/extract-done.png" width="44%" alt="RustyRAR standalone extraction completed window">
</p>

## Why RustyRAR

- **Modern Dark-First Interface with Full Menu Bar & 12 Languages.** Features a sleek dark default theme (with Light and Soft Gray options), an elevated gradient top bar with a dedicated **Menu** (`File`, `Commands`, `Edit`, `Tools`, `View`, `Options`, `Help`), a quick language switcher supporting **10 languages** (`English`, `العربية` with full RTL, `Español`, `Türkçe`, `Deutsch`, `Français`, `Português`, `Русский`, `繁體中文`, `简体中文`), a split icon-only action toolbar with rich tooltips, and a clean Welcome screen.
- **Clean, Non-Freezing UI.** Compression, extraction, previews, and integrity checks run off the UI thread with instant **Pause / Resume** and immediate cooperative **Cancel** across all archive formats.
- **Smart Extract (BandiZip-Style).** Extracts directly beside the archive when it contains a single root item, or into a dedicated subfolder when it has multiple top-level entries.
- **Zero Missing DLL Crashes & No Background PowerShell.** Compiled with MSVC static `WebView2LoaderStatic.lib` linking, multi-stage WebView2 fallback (`webview2\` beside exe -> portable -> Evergreen -> Edge), and native WinHTTP updates.
- **Quick Look Preview.** Inspect text, source code, images, or binary hex dumps right inside an archive before extracting.
- **Drag and Drop Both Ways.** Drop archives to open them, drop files/folders to compress them, or drag selected archive entries straight out to Windows Explorer.
- **Zip-Slip Protection.** Every extracted path is strictly sanitized against `..`, drive letters, UNC paths, NUL bytes, Windows reserved device names, and escaping symlinks.
- **Native Windows Shell Integration.** Reversible per-user (`HKCU`) unified **RustyRAR** right-click submenu (**Open with RustyRAR**, **Extract Here**, **Extract to Folder**) plus **Compress with RustyRAR** and registration inside Windows' native **Open with...** dialog.

## Supported Formats

| Format | Browse & Preview | Extract | Create | AES-256 Encryption |
| --- | :---: | :---: | :---: | :---: |
| `.zip` | Yes | Yes | Yes | Create & Extract |
| `.7z` | Yes | Yes | Yes | Create & Extract |
| `.rar` | Yes | Yes | Optional (`Rar.exe`)* | Create (`Rar.exe`) & Extract |
| `.tar` | Yes | Yes | Yes | - |
| `.tar.gz` / `.tgz` | Yes | Yes | Yes | - |
| `.tar.zst` / `.tzst` | Yes | Yes | Yes | - |
| `.gz` | Yes | Yes | Yes | - |
| `.zst` | Yes | Yes | Yes | - |

<sub>*RAR creation uses an optional user-supplied external WinRAR `Rar.exe` configured in Settings (no proprietary code bundled); use `.7z` or `.zip` for built-in creation.</sub>

## Desktop vs CLI

Both executables share the same Rust engine (`rustyrar-core`):

- **`rustyrar-desktop.exe`** — Visual desktop explorer, Welcome screen, `Menu` bar, preview pane, Smart Extract, drag-and-drop, standalone extraction box, themes (Dark / Light / Soft Gray), and built-in WinHTTP updater.
- **`rustyrar.exe`** — Fast, zero-dependency terminal CLI for scripts and automation.

```powershell
rustyrar.exe list bundle.zip
rustyrar.exe create backup.zip .\folder --level maximum --password "secret"
rustyrar.exe extract bundle.7z --to-folder
rustyrar.exe extract bundle.rar --here
rustyrar.exe test bundle.zip
```

## Workspace Layout

```text
crates/rustyrar-core   Standalone Rust archive, encryption & security engine
crates/rustyrar-cli    Standalone command-line tool (rustyrar.exe)
desktop/               Tauri v2 + React + TypeScript + Tailwind + shadcn/ui + GSAP GUI
scripts/               NSIS Windows installer & HKCU context menu scripts
design-system/         Color, spacing, and typography tokens
docs/                  Brand guidelines
Run.ps1 / Run.bat      Fast local dev launcher linked to external dev_cache
AGENT.md               Project architecture and AI workflow directives
```

## Fast Local Preview

Launch the live development preview locally using the Title Case runner scripts (automatically routes heavy Rust/Node build caches to your shared `dev_cache` and keeps the repository clean):

```powershell
.\Run.ps1
```

Or double-click **`Run.bat`** from Windows Explorer.

## Building from Source

Requires Windows 10/11, Rust (stable MSVC toolchain), Node.js, and optionally NSIS 3.x for the installer:

```powershell
cd desktop
npm ci
npm run build
cd ..
cargo test --workspace
cargo build --release -p rustyrar-cli -p rustyrar-desktop
```

## Privacy

RustyRAR runs 100% offline with zero accounts, analytics, or telemetry. It connects online only via native Windows WinHTTP when checking GitHub Releases for updates (and to download the official installer when you click **Update now**).

## Acknowledgements

Based on the original [RustyRAR](https://github.com/Sujalx77/Rustyrar) by [Sujalx7](https://github.com/Sujalx77), with UI structure, spacing rhythm, and surface tokens inspired by [Arke](https://github.com/Koimsurai/Arke). Built with Rust, Tauri v2, React, Tailwind CSS, shadcn/ui, GSAP, `zip`, `flate2`, `tar`, `sevenz-rust`, `zstd`, `unrar`, and `rayon`.

## License

- **License:** [MIT](LICENSE)
