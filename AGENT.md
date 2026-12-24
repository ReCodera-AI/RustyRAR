# RustyRAR — Agent Architecture & Workflow Directives

## 1. Program Overview & Architecture

**RustyRAR** is a fast, memory-safe, multi-threaded desktop and command-line archive manager for Windows built with **Rust**, **Tauri v2**, **React 19**, **TypeScript**, **Tailwind CSS v4**, **Radix UI (shadcn/ui)**, and **GSAP**.

### Repository Structure

```text
crates/
  rustyrar-core/    Shared Rust archive, encryption (AES-256), Zip-Slip security,
                    progress/cancellation, preview, and Smart Extract engine
  rustyrar-cli/     Zero-dependency command-line utility (rustyrar.exe)
desktop/
  src/              React + TypeScript + Tailwind v4 + Radix UI desktop frontend
  src-tauri/        Tauri v2 native Rust host, HKCU Explorer submenu integration,
                    native WinHTTP updater, WebView2 fallback, and optional Rar.exe bridge
  public/           Static frontend assets including the official application icon
design-system/      Design tokens (MASTER.md, tokens.css, tokens.json)
docs/               Brand guidelines
scripts/            NSIS installer and Windows HKCU Explorer context menu scripts
Run.ps1 / Run.bat   Fast local runner linked dynamically to external dev_cache
```

### Core Engineering Guarantees

- **Desktop UI Engine:** Tauri v2 + React (`desktop/src` + `desktop/src-tauri`) built with MSVC (`x86_64-pc-windows-msvc`) so `WebView2LoaderStatic.lib` is statically linked directly into the binary with zero `WebView2Loader.dll` or `libwinpthread-1.dll` runtime DLL crashes.
- **WebView2 Resolution Order:** Bundled `webview2\` beside the executable -> per-user portable runtime -> system/user Evergreen Edge WebView2 -> Microsoft Edge browser fallback.
- **Zero Background PowerShell:** Update checking and downloading run natively over Windows WinHTTP (`winhttp.dll`), with no background `powershell.exe` processes.
- **Archive Engine (`rustyrar-core`):** Supports ZIP, 7Z, RAR (read/extract + optional external WinRAR `Rar.exe` for creation), TAR, TAR.GZ, TAR.ZST, GZ, and ZST with strict Zip-Slip sanitization, MS-DOS RAR timestamps, cooperative pause/cancel, and BandiZip-style Smart Extract.
- **Windows Shell Integration:** Unified per-user (`HKCU`) Explorer `RustyRAR` submenu (`Open with RustyRAR`, `Extract Here`, `Extract to Folder`) plus `Compress with RustyRAR`.

---

## 2. Mandatory Workflow & Storage Rules

### Rule 1 — Heavy Build & Cache Artifacts Belong in `dev_cache`

- All large temporary files, build outputs, dependency trees, and toolchain caches used during development or when generating `.exe` builds (whether **Portable** or **Installer**) MUST be routed to the external shared `dev_cache` directory so they can be reused across multiple projects without bloating this repository:
  - Rust build target (`CARGO_TARGET_DIR` -> `<dev_cache>/rust/target-rustyrar`)
  - Cargo registry/cache (`CARGO_HOME` -> `<dev_cache>/rust/cargo`)
  - Node package dependencies & Vite caches (`<dev_cache>/node/rustyrar/node_modules`, `<dev_cache>/node/rustyrar/vite-cache`, `<dev_cache>/node/rustyrar/dist`)
  - Shared npm & Node compile caches (`npm_config_cache` -> `<dev_cache>/node/npm-cache`, `NODE_COMPILE_CACHE` -> `<dev_cache>/node/node-compile-cache`)
- **Do Not Hardcode the `dev_cache` Path:** Never write or hardcode the full absolute path of `dev_cache` in this document, source files, or committed configuration. Always resolve it dynamically (for example via the `DEV_CACHE_DIR` environment variable or relative discovery in local runner scripts).
- **Ask When Unknown:** If at any time an AI agent does not know or cannot resolve the location of `dev_cache`, it MUST stop and ask the user for the path before installing packages, compiling, or writing caches.
- **Preserve Existing `dev_cache` Contents:** Never delete, prune, or overwrite unrelated existing files or folders inside `dev_cache`.

### Rule 2 — Small Single-Project Temporary Files Go in `Work_Space`

- If an AI agent needs to create small, disposable temporary files, one-off helper scripts, or local scratch fixtures that belong only to this project and are not shared with other programs:
  1. Create a folder named `Work_Space` in the project root.
  2. Place all such small temporary files strictly inside `Work_Space`.
  3. Immediately after completing and verifying the task, delete all temporary files inside `Work_Space` and remove the `Work_Space` folder itself.

### Rule 3 — Keep the Project Repository Strictly Clean

- The local project directory must contain **only** real project source code, configuration, design assets, scripts, and documentation.
- Never leave `target/`, `desktop/node_modules/`, `desktop/dist/`, `desktop/.vite/`, or `Work_Space/` inside the repository after a task or local run finishes.
- Before concluding any task, verify repository cleanliness with `git status --ignored` and a directory check.

### Rule 4 — Local Preview vs. Final Release Builds

- For day-to-day testing, UI reviews, and rapid iteration, use the fast local runner (`Run.ps1` / `Run.bat`), which connects directly to `dev_cache` and cleans up any temporary directory links automatically on exit.
- **Do not** build a final **Portable** or **Installer** `.exe` unless the user explicitly requests creating that release build.
- Whenever a final release build is explicitly requested, ensure the generated deliverable has zero runtime dependency on `dev_cache`.

### Rule 5 — Verification & Git Discipline

- Verify Rust changes with `cargo test --workspace` (with `CARGO_TARGET_DIR` pointing inside `dev_cache`) and frontend changes with TypeScript type-checking (`tsc --noEmit`) and Vite.
- Commit changes in clean, focused, atomic commits following Conventional Commits (`feat:`, `fix:`, `docs:`, `chore:`, `refactor:`) and leave the Git working tree completely clean.
