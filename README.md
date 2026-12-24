<p align="center"><img src=".github/assets/logo.png" width="104" alt="RustyRAR logo"></p>

<h1 align="center">RustyRAR</h1>

<p align="center"><b>Fast, memory-safe, multi-threaded desktop archive manager.</b><br>
Written in Rust with Tauri v2 for Windows — zero ads, zero missing DLL crashes, zero background PowerShell.<br>
<sub>Version <code>v0.3.9</code> · Build <code>26122401</code> · 10 Languages including Arabic (RTL)</sub></p>

<p align="center">
  <a href="https://github.com/ReCodera-AI/RustyRAR/releases/latest"><img src="https://img.shields.io/github/v/release/ReCodera-AI/RustyRAR?label=version&color=c2410c" alt="Latest release"></a>
  <img src="https://img.shields.io/badge/build-26122401-c2410c" alt="Build 26122401">
  <a href="https://github.com/ReCodera-AI/RustyRAR/releases"><img src="https://img.shields.io/github/downloads/ReCodera-AI/RustyRAR/total?label=downloads&color=c2410c" alt="Total downloads"></a>
  <a href="https://github.com/ReCodera-AI/RustyRAR/stargazers"><img src="https://img.shields.io/github/stars/ReCodera-AI/RustyRAR?style=flat&label=stars&color=c2410c" alt="GitHub stars"></a>
  <img src="https://img.shields.io/badge/Windows-10%20%7C%2011-c2410c" alt="Windows 10 and 11">
  <img src="https://img.shields.io/badge/Rust-Tauri%20v2-c2410c" alt="Built with Rust and Tauri v2">
  <img src="https://img.shields.io/badge/license-MIT-c2410c" alt="MIT license">
</p>

<p align="center">
  <img src=".github/assets/cover.png" alt="RustyRAR — Fast, memory-safe, multi-threaded desktop archive manager">
</p>

<p align="center">
  <img src=".github/assets/hero.png" alt="RustyRAR browsing a ZIP archive with compression ratios, archive scope filters, split quick action bar, and modern title bar">
</p>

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

- **Modern Dark-First Interface with Full Menu Bar & 10 Languages.** Features a sleek dark default theme (with Light and Soft Gray options), an elevated gradient top bar with a dedicated **Menu** (`File`, `Commands`, `Edit`, `Tools`, `View`, `Options`, `Help`), a quick language switcher supporting **10 languages** (`English`, `العربية` with full RTL, `Español`, `Türkçe`, `Deutsch`, `Français`, `Português`, `Русский`, `繁體中文`, `简体中文`), a split icon-only action toolbar with rich tooltips, and a clean Welcome screen.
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
