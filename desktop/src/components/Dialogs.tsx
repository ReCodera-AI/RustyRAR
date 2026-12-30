import React, { useEffect, useState } from "react";
import { AlertCircle, FolderPlus, Lock, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RustyRarMark } from "@/components/FileIcons";
import { Keycap } from "@/components/ui/primitives";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Alert,
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  Input,
  Separator,
  Switch,
} from "@/components/ui/primitives";
import {
  detectRarExe,
  pickFilesOrFolders,
  pickFolderDestination,
  pickRarExecutable,
  pickSaveArchivePath,
} from "@/lib/tauri";
import { basename, dirname, formatBytes } from "@/lib/format";
import { APP_BUILD, LANGUAGES, tr, type LanguageCode } from "@/lib/i18n";
import type {
  ArchiveFormat,
  ArchiveListing,
  CompressionLevel,
  ContextMenuStatus,
  DensityMode,
  ExtractTarget,
  ThemeMode,
  UpdateInfo,
} from "@/types/archive";

/* --- Create Archive Dialog --- */

interface CreateArchiveDialogProps {
  open: boolean;
  initialInputs: string[];
  rarExePath: string;
  onOpenSettings: () => void;
  onOpenChange: (open: boolean) => void;
  onConfirm: (opts: {
    inputs: string[];
    outputPath: string;
    format: ArchiveFormat;
    level: CompressionLevel;
    password: string | null;
    threads: number;
    volumeSize?: number;
  }) => void;
}

const FORMAT_EXT: Record<ArchiveFormat, string> = {
  zip: "zip",
  seven_z: "7z",
  tar_gz: "tar.gz",
  zst: "zst",
  tar: "tar",
  tar_zst: "tar.zst",
  gz: "gz",
  rar: "rar",
};

export function CreateArchiveDialog({
  open,
  initialInputs,
  rarExePath,
  onOpenSettings,
  onOpenChange,
  onConfirm,
}: CreateArchiveDialogProps) {
  const [inputs, setInputs] = useState<string[]>(initialInputs);
  const [format, setFormat] = useState<ArchiveFormat>("zip");
  const [level, setLevel] = useState<CompressionLevel>("normal");
  const [outputPath, setOutputPath] = useState<string>("");
  const [encrypt, setEncrypt] = useState(false);
  const [password, setPassword] = useState("");
  const [partSize, setPartSize] = useState("");
  const [threads, setThreads] = useState<string>("0");
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setInputs(initialInputs);
    setErr(null);
    setEncrypt(false);
    setPassword("");
    if (initialInputs.length > 0) {
      const first = initialInputs[0];
      const base = basename(first).replace(/\.[^.]+$/, "") || "archive";
      const sep = first.includes("\\") ? "\\" : "/";
      setOutputPath(`${dirname(first)}${sep}${base}.${FORMAT_EXT[format]}`);
    } else {
      setOutputPath("");
    }
  }, [open, initialInputs]);

  const handleFormatChange = (next: ArchiveFormat) => {
    setFormat(next);
    if (next !== "zip" && next !== "seven_z" && next !== "rar") {
      setEncrypt(false);
      setPassword("");
    }
    if (outputPath) {
      const stripped = outputPath.replace(/\.(zip|7z|rar|tar\.gz|tar\.zst|tgz|tzst|tar|gz|zst)$/i, "");
      setOutputPath(`${stripped}.${FORMAT_EXT[next]}`);
    }
  };

  const supportsEncryption = format === "zip" || format === "seven_z" || format === "rar";
  const hasRarExe = Boolean(rarExePath.trim());

  const addItems = async (dir: boolean) => {
    const picked = await pickFilesOrFolders(dir);
    if (picked.length === 0) return;
    setInputs((prev) => Array.from(new Set([...prev, ...picked])));
    if (!outputPath && picked[0]) {
      const first = picked[0];
      const base = basename(first).replace(/\.[^.]+$/, "") || "archive";
      const sep = first.includes("\\") ? "\\" : "/";
      setOutputPath(`${dirname(first)}${sep}${base}.${FORMAT_EXT[format]}`);
    }
  };

  const browseOutput = async () => {
    const def = outputPath || `archive.${FORMAT_EXT[format]}`;
    const chosen = await pickSaveArchivePath(def, FORMAT_EXT[format]);
    if (chosen) setOutputPath(chosen);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (inputs.length === 0) {
      setErr("Add at least one file or folder to compress.");
      return;
    }
    if (!outputPath.trim()) {
      setErr("Choose an output archive path.");
      return;
    }
    if (format === "rar" && !hasRarExe) {
      setErr("Creating .rar archives requires WinRAR's Rar.exe. Configure it in Settings first.");
      return;
    }
    if (encrypt && !password.trim()) {
      setErr("Enter an encryption password or turn encryption off.");
      return;
    }
    onConfirm({
      inputs,
      outputPath: outputPath.trim(),
      format,
      level,
      password: encrypt && supportsEncryption ? password : null,
      volumeSize: format !== "rar" && partSize ? Number(partSize) * 1048576 : undefined,
      threads: Math.max(0, Number.parseInt(threads, 10) || 0),
    });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent wide>
        <form onSubmit={submit}>
          <DialogHeader>
            <DialogTitle>Create archive</DialogTitle>
            <DialogDescription>
              Compress files and folders with multi-threaded workers and optional AES-256 encryption.
            </DialogDescription>
          </DialogHeader>

          <FieldGroup className="mt-4">
            <Field>
              <div className="flex items-center justify-between">
                <FieldLabel>Source files & folders ({inputs.length})</FieldLabel>
                <div className="flex items-center gap-1.5">
                  <Button type="button" size="xs" variant="outline" onClick={() => addItems(false)}>
                    <Plus data-icon="inline-start" />
                    Add files
                  </Button>
                  <Button type="button" size="xs" variant="outline" onClick={() => addItems(true)}>
                    <FolderPlus data-icon="inline-start" />
                    Add folders
                  </Button>
                </div>
              </div>
              <div className="max-h-28 overflow-y-auto rounded-[var(--rr-r-8)] border border-[var(--rr-line)] bg-[var(--rr-wash)] p-1.5">
                {inputs.length === 0 ? (
                  <p className="px-2 py-2 text-[12px] text-[var(--rr-text-subtle)]">
                    No inputs selected yet.
                  </p>
                ) : (
                  inputs.map((item) => (
                    <div
                      key={item}
                      className="flex items-center justify-between gap-2 rounded-[var(--rr-r-4)] px-2 py-1 text-[12px] hover:bg-[var(--rr-wash)]"
                    >
                      <span className="truncate font-mono text-foreground">{item}</span>
                      <button
                        type="button"
                        onClick={() => setInputs((p) => p.filter((x) => x !== item))}
                        aria-label={`Remove ${basename(item)}`}
                        className="shrink-0 cursor-pointer text-[var(--rr-text-subtle)] hover:text-[var(--rr-danger)]"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </Field>

            <div className="grid grid-cols-2 gap-3">
              <Field>
                <FieldLabel htmlFor="create-format">Archive format</FieldLabel>
                <Select value={format} onValueChange={(v) => handleFormatChange(v as ArchiveFormat)}>
                  <SelectTrigger id="create-format" aria-label="Archive format">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="zip">ZIP (.zip)</SelectItem>
                      <SelectItem value="seven_z">7-Zip (.7z)</SelectItem>
                      <SelectItem value="rar">RAR (.rar · via Rar.exe)</SelectItem>
                      <SelectItem value="tar_gz">TAR + GZip (.tar.gz)</SelectItem>
                      <SelectItem value="zst">Zstandard (.zst)</SelectItem>
                      <SelectItem value="tar_zst">TAR + Zstd (.tar.zst)</SelectItem>
                      <SelectItem value="tar">TAR (.tar)</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>

              <Field>
                <FieldLabel htmlFor="create-level">Compression level</FieldLabel>
                <Select value={level} onValueChange={(v) => setLevel(v as CompressionLevel)}>
                  <SelectTrigger id="create-level" aria-label="Compression level">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="store">
                        {format === "seven_z" ? "Store (fastest, minimal)" : "Store (fastest, 0%)"}
                      </SelectItem>
                      <SelectItem value="fast">Fast</SelectItem>
                      <SelectItem value="normal">Normal</SelectItem>
                      <SelectItem value="maximum">Maximum</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>
            </div>

            <Field>
              <FieldLabel htmlFor="create-output">Destination archive</FieldLabel>
              <div className="flex gap-2">
                <Input
                  id="create-output"
                  value={outputPath}
                  onChange={(e) => setOutputPath(e.target.value)}
                  placeholder="C:\Users\...\archive.zip"
                />
                <Button type="button" variant="outline" onClick={browseOutput}>
                  Browse…
                </Button>
              </div>
            </Field>

            {format === "rar" ? (
              <div className="flex items-center justify-between gap-2 rounded-[var(--rr-r-8)] border border-[var(--rr-line)] bg-[var(--rr-surface)] px-3 py-2 text-[12px]">
                <span className="truncate text-[var(--rr-text-muted)]">
                  {hasRarExe
                    ? `Using external Rar.exe: ${rarExePath}`
                    : "Creating .rar requires WinRAR's external Rar.exe (not bundled)."}
                </span>
                {!hasRarExe ? (
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    onClick={() => {
                      onOpenChange(false);
                      onOpenSettings();
                    }}
                  >
                    Configure
                  </Button>
                ) : null}
              </div>
            ) : null}

            <div className="grid grid-cols-[1fr_140px] gap-3">
              <Field orientation="horizontal" className="rounded-[var(--rr-r-8)] border border-[var(--rr-line)] px-3 py-2">
                <div className="flex flex-col">
                  <FieldLabel className="flex items-center gap-1.5">
                    <Lock className="size-3.5 text-[var(--rr-text-muted)]" />
                    AES-256 encryption
                  </FieldLabel>
                  <FieldDescription>
                    {supportsEncryption ? "Encrypt archive entries" : "Available for ZIP, 7Z, and RAR"}
                  </FieldDescription>
                </div>
                <Switch
                  checked={encrypt}
                  disabled={!supportsEncryption}
                  onCheckedChange={setEncrypt}
                  aria-label="Enable AES-256 encryption"
                />
              </Field>

              <Field>
                <FieldLabel htmlFor="threads-input">Worker threads</FieldLabel>
                <Input
                  id="threads-input"
                  type="number"
                  min={0}
                  max={64}
                  value={threads}
                  onChange={(e) => setThreads(e.target.value)}
                  placeholder="0 = Auto"
                />
              </Field>
            </div>

            {format !== "rar" && (
              <Field>
                <FieldLabel htmlFor="part-size">Split into volumes (MiB)</FieldLabel>
                <Input id="part-size" type="number" min={1} max={1048576}
                  placeholder="Leave blank for one file" value={partSize}
                  onChange={(e) => setPartSize(e.target.value)} />
              </Field>
            )}

            {encrypt && supportsEncryption ? (
              <Field>
                <FieldLabel htmlFor="create-password">Encryption password</FieldLabel>
                <Input
                  id="create-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter strong password"
                  autoFocus
                />
              </Field>
            ) : null}

            {err ? (
              <Alert variant="destructive">
                <AlertCircle className="size-4 shrink-0" />
                <span>{err}</span>
              </Alert>
            ) : null}
          </FieldGroup>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit">Create archive</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/* --- Extract Custom / Options Dialog --- */

interface ExtractDialogProps {
  open: boolean;
  archivePath: string;
  selectedCount: number;
  onOpenChange: (open: boolean) => void;
  onConfirm: (target: ExtractTarget, overwrite: boolean, password: string | null) => void;
}

export function ExtractDialog({
  open,
  archivePath,
  selectedCount,
  onOpenChange,
  onConfirm,
}: ExtractDialogProps) {
  const [mode, setMode] = useState<"to_folder" | "here" | "custom">("custom");
  const [customDir, setCustomDir] = useState<string>(dirname(archivePath));
  const [overwrite, setOverwrite] = useState(true);
  const [password, setPassword] = useState("");

  useEffect(() => {
    if (open) {
      setCustomDir(dirname(archivePath));
      setPassword("");
    }
  }, [open, archivePath]);

  const browse = async () => {
    const dir = await pickFolderDestination("Extract files to");
    if (dir) setCustomDir(dir);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const target: ExtractTarget =
      mode === "here"
        ? { mode: "here" }
        : mode === "to_folder"
          ? { mode: "to_folder" }
          : { mode: "custom", path: customDir };
    onConfirm(target, overwrite, password || null);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form onSubmit={submit}>
          <DialogHeader>
            <DialogTitle>Extract archive</DialogTitle>
            <DialogDescription>
              {selectedCount > 0
                ? `Extracting ${selectedCount} selected item(s) with Zip-Slip path sanitization.`
                : `Extracting all files from ${basename(archivePath)}.`}
            </DialogDescription>
          </DialogHeader>

          <FieldGroup className="mt-4">
            <Field>
              <FieldLabel htmlFor="extract-mode">Extraction mode</FieldLabel>
              <Select value={mode} onValueChange={(v) => setMode(v as typeof mode)}>
                <SelectTrigger id="extract-mode" aria-label="Extraction mode">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value="custom">Extract to custom path</SelectItem>
                    <SelectItem value="to_folder">Extract to archive folder</SelectItem>
                    <SelectItem value="here">Extract here (beside archive)</SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
            </Field>

            {mode === "custom" ? (
              <Field>
                <FieldLabel htmlFor="extract-dir">Destination folder</FieldLabel>
                <div className="flex gap-2">
                  <Input
                    id="extract-dir"
                    value={customDir}
                    onChange={(e) => setCustomDir(e.target.value)}
                  />
                  <Button type="button" variant="outline" onClick={browse}>
                    Browse…
                  </Button>
                </div>
              </Field>
            ) : null}

            <Field>
              <FieldLabel htmlFor="extract-pw">Password (if encrypted)</FieldLabel>
              <Input
                id="extract-pw"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Leave blank if unencrypted"
              />
            </Field>

            <Field orientation="horizontal">
              <FieldLabel>Overwrite existing files</FieldLabel>
              <Switch checked={overwrite} onCheckedChange={setOverwrite} />
            </Field>
          </FieldGroup>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit">Extract files</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/* --- Password Prompt Dialog --- */

interface PasswordDialogProps {
  open: boolean;
  archiveName: string;
  errorMessage: string | null;
  onOpenChange: (open: boolean) => void;
  onSubmit: (password: string) => void;
}

export function PasswordDialog({
  open,
  archiveName,
  errorMessage,
  onOpenChange,
  onSubmit,
}: PasswordDialogProps) {
  const [pw, setPw] = useState("");

  useEffect(() => {
    if (open) setPw("");
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSubmit(pw);
          }}
        >
          <DialogHeader>
            <DialogTitle>Password required</DialogTitle>
            <DialogDescription>
              Enter the password for {archiveName} to decrypt its contents.
            </DialogDescription>
          </DialogHeader>

          <FieldGroup className="mt-4">
            <Field>
              <FieldLabel htmlFor="archive-pw-prompt">Password</FieldLabel>
              <Input
                id="archive-pw-prompt"
                type="password"
                value={pw}
                onChange={(e) => setPw(e.target.value)}
                autoFocus
              />
            </Field>

            {errorMessage ? (
              <Alert variant="destructive">
                <AlertCircle className="size-4 shrink-0" />
                <span>{errorMessage}</span>
              </Alert>
            ) : null}
          </FieldGroup>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit">Unlock archive</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/* --- Settings & OS Integration Dialog --- */

interface SettingsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  language: LanguageCode;
  onLanguageChange: (lang: LanguageCode) => void;
  theme: ThemeMode;
  onThemeChange: (theme: ThemeMode) => void;
  density: DensityMode;
  onDensityChange: (density: DensityMode) => void;
  rarExePath: string;
  onRarExePathChange: (path: string) => void;
  contextMenuStatus: ContextMenuStatus;
  onToggleContextMenu: (enable: boolean) => Promise<void>;
  quickCloseDelay: number;
  onQuickCloseDelayChange: (secs: number) => void;
  appVersion: string;
  updateInfo: UpdateInfo | null;
  checkingUpdate: boolean;
  installingUpdate: boolean;
  updateError: string | null;
  onCheckUpdate: () => Promise<void>;
  onInstallUpdate: () => Promise<void>;
}

export function SettingsDialog({
  open,
  onOpenChange,
  language,
  onLanguageChange,
  theme,
  onThemeChange,
  density,
  onDensityChange,
  rarExePath,
  onRarExePathChange,
  contextMenuStatus,
  onToggleContextMenu,
  quickCloseDelay,
  onQuickCloseDelayChange,
  appVersion,
  updateInfo,
  checkingUpdate,
  installingUpdate,
  updateError,
  onCheckUpdate,
  onInstallUpdate,
}: SettingsDialogProps) {
  const [savingCtx, setSavingCtx] = useState(false);
  const [ctxErr, setCtxErr] = useState<string | null>(null);
  const [rarStatus, setRarStatus] = useState<string | null>(null);
  const t = (key: string) => tr(language, key);

  const handleCtxToggle = async (next: boolean) => {
    setSavingCtx(true);
    setCtxErr(null);
    try {
      await onToggleContextMenu(next);
    } catch (e) {
      setCtxErr(String(e));
    } finally {
      setSavingCtx(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent wide>
        <DialogHeader>
          <DialogTitle>{t("Settings")}</DialogTitle>
          <DialogDescription>
            {t("Customize appearance, row density, and Windows Explorer shell integration.")}
          </DialogDescription>
        </DialogHeader>

        <FieldGroup className="mt-4">
          <div className="grid grid-cols-3 gap-3">
            <Field>
              <FieldLabel htmlFor="settings-language">{t("Language")}</FieldLabel>
              <Select value={language} onValueChange={(v) => onLanguageChange(v as LanguageCode)}>
                <SelectTrigger id="settings-language" aria-label={t("Language")}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {LANGUAGES.map((opt) => (
                      <SelectItem key={opt.code} value={opt.code}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </Field>

            <Field>
              <FieldLabel htmlFor="settings-theme">{t("Color theme")}</FieldLabel>
              <Select value={theme} onValueChange={(v) => onThemeChange(v as ThemeMode)}>
                <SelectTrigger id="settings-theme" aria-label={t("Color theme")}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value="dark">{t("Dark Theme")}</SelectItem>
                    <SelectItem value="light">{t("Light Theme (Classic)")}</SelectItem>
                    <SelectItem value="gray">{t("Soft Gray Theme")}</SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
            </Field>

            <Field>
              <FieldLabel htmlFor="settings-density">{t("List density")}</FieldLabel>
              <Select value={density} onValueChange={(v) => onDensityChange(v as DensityMode)}>
                <SelectTrigger id="settings-density" aria-label={t("List density")}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value="compact">{t("Compact")}</SelectItem>
                    <SelectItem value="standard">{t("Standard")}</SelectItem>
                    <SelectItem value="comfortable">{t("Comfortable")}</SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
            </Field>
          </div>

          <Separator className="my-1" />

          <Field orientation="horizontal">
            <div className="flex flex-col pe-4">
              <FieldLabel>{t("Windows Explorer context menu")}</FieldLabel>
              <FieldDescription>
                Adds a WinRAR-style cascading "RustyRAR" submenu to right-click menus for files and folders (Add to archive…, Compress to ZIP / 7-Zip / TAR.GZ) and archives (Open, Extract Here, Extract to Folder, Smart Extract) under current user (HKCU, reversible, no admin required).
              </FieldDescription>
            </div>
            <Switch
              checked={contextMenuStatus.enabled}
              disabled={!contextMenuStatus.supported || savingCtx}
              onCheckedChange={handleCtxToggle}
              aria-label={t("Windows Explorer context menu")}
            />
          </Field>

          {ctxErr ? (
            <Alert variant="destructive">
              <AlertCircle className="size-4 shrink-0" />
              <span>{ctxErr}</span>
            </Alert>
          ) : null}

          <Separator className="my-1" />

          <Field>
            <FieldLabel htmlFor="settings-rar-exe">{t("External RAR encoder (optional)")}</FieldLabel>
            <FieldDescription>
              Point to WinRAR's Rar.exe to enable creating .rar archives without bundling proprietary code.
            </FieldDescription>
            <div className="mt-1 flex gap-2">
              <Input
                id="settings-rar-exe"
                value={rarExePath}
                onChange={(e) => {
                  setRarStatus(null);
                  onRarExePathChange(e.target.value);
                }}
                placeholder="C:\Program Files\WinRAR\Rar.exe"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={async () => {
                  const chosen = await pickRarExecutable();
                  if (chosen) {
                    onRarExePathChange(chosen);
                    setRarStatus(null);
                  }
                }}
              >
                {t("Browse…")}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={async () => {
                  const found = await detectRarExe();
                  if (found) {
                    onRarExePathChange(found);
                    setRarStatus(`Detected: ${found}`);
                  } else {
                    setRarStatus("WinRAR Rar.exe was not found on this device.");
                  }
                }}
              >
                {t("Auto-detect")}
              </Button>
            </div>
            {rarStatus ? (
              <span className="mt-1 text-[11px] text-[var(--rr-text-subtle)]">{rarStatus}</span>
            ) : null}
          </Field>
          <Field orientation="horizontal">
            <div className="flex flex-col pr-4">
              <FieldLabel>{t("Close when done")}</FieldLabel>
              <FieldDescription>
                {t("In standalone mode, close the window automatically after a successful operation.")}
              </FieldDescription>
            </div>
            <Switch
              checked={quickCloseDelay > 0}
              onCheckedChange={(checked) => {
                onQuickCloseDelayChange(checked ? (quickCloseDelay > 0 ? quickCloseDelay : 3) : 0);
              }}
              aria-label="Close when done"
            />
          </Field>
          {quickCloseDelay > 0 ? (
            <Field>
              <FieldLabel htmlFor="settings-close-delay">{t("Countdown delay")}</FieldLabel>
              <Select
                value={String(quickCloseDelay)}
                onValueChange={(v) => onQuickCloseDelayChange(Number(v))}
              >
                <SelectTrigger id="settings-close-delay" aria-label="Countdown delay">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value="1">1 s</SelectItem>
                    <SelectItem value="3">3 s</SelectItem>
                    <SelectItem value="5">5 s</SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
            </Field>
          ) : null}

          <Separator className="my-1" />

          {/* Updates section */}
          <div className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex flex-col gap-0.5">
                <span className="text-[13px] font-medium text-foreground">{t("Updates")}</span>
                <span className="text-[12px] text-[var(--rr-text-subtle)]">
                  {checkingUpdate
                    ? t("Checking…")
                    : updateInfo?.updateAvailable
                      ? `New version available: v${updateInfo.latestVersion} (installed: v${appVersion})`
                      : updateInfo
                        ? `You are up to date (v${appVersion} · Build ${APP_BUILD})`
                        : `v${appVersion} · ${t("Build")} ${APP_BUILD}`}
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={checkingUpdate || installingUpdate}
                  onClick={() => void onCheckUpdate()}
                >
                  {checkingUpdate ? t("Checking…") : t("Check now")}
                </Button>
                {updateInfo?.updateAvailable && updateInfo.installerUrl && updateInfo.installerName ? (
                  <Button
                    size="sm"
                    disabled={installingUpdate}
                    onClick={() => void onInstallUpdate()}
                  >
                    {installingUpdate ? t("Updating…") : t("Update now")}
                  </Button>
                ) : null}
              </div>
            </div>

            {updateInfo?.updateAvailable && updateInfo.notes ? (
              <div className="max-h-24 overflow-y-auto rounded-[var(--rr-r-8)] border border-[var(--rr-line)] bg-[var(--rr-surface)] p-2.5 text-[11px] whitespace-pre-wrap text-[var(--rr-text-muted)]">
                {updateInfo.notes.slice(0, 600)}
              </div>
            ) : null}

            {updateError ? (
              <Alert variant="destructive">
                <AlertCircle className="size-4 shrink-0" />
                <span>{updateError}</span>
              </Alert>
            ) : null}
          </div>

          <Separator className="my-1" />

          <div className="flex items-center justify-between gap-4 text-[12px]">
            <div className="flex flex-col gap-0.5">
              <span className="font-medium text-foreground">{t("About RustyRAR")}</span>
              <span className="text-[var(--rr-text-subtle)]">
                {t("Version")} {appVersion} ({t("Build")} {APP_BUILD}) · Tauri v2 + Rust Edition
              </span>
            </div>
            <a
              href="https://github.com/ReCodera-AI/RustyRAR"
              target="_blank"
              rel="noreferrer"
              className="font-medium text-[var(--rr-signal)] hover:underline"
            >
              github.com/ReCodera-AI/RustyRAR
            </a>
          </div>
        </FieldGroup>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t("Done")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* --- About RustyRAR Dialog --- */

export function AboutDialog({
  open,
  onOpenChange,
  language,
  appVersion,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  language: LanguageCode;
  appVersion: string;
}) {
  const t = (key: string) => tr(language, key);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <div className="flex flex-col items-center gap-3.5 pt-2 text-center">
          <div className="flex items-center justify-center drop-shadow-[0_12px_24px_rgba(194,65,12,0.28)]">
            <RustyRarMark size={84} />
          </div>
          <div className="flex flex-col items-center gap-1">
            <DialogTitle className="text-[22px] font-bold tracking-tight">RustyRAR</DialogTitle>
            <DialogDescription className="font-mono text-[11px]">
              {t("Version")} {appVersion} ({t("Build")} {APP_BUILD}) · Rust + Tauri v2
            </DialogDescription>
          </div>
          <p className="max-w-[360px] text-[12px] leading-relaxed text-[var(--rr-text-muted)]">
            {t(
              "Fast, memory-safe, multi-threaded archive manager for Windows — built in Rust with AES-256 encryption, Smart Extract, and Quick Look previews.",
            )}
          </p>
          <div className="mt-1 flex items-center gap-3 text-[12px]">
            <a
              href="https://github.com/ReCodera-AI/RustyRAR"
              target="_blank"
              rel="noreferrer"
              className="font-medium text-[var(--rr-signal)] hover:underline"
            >
              ReCodera-AI / RustyRAR
            </a>
            <span className="text-[var(--rr-text-subtle)]">·</span>
            <span className="text-[var(--rr-text-subtle)]">MIT License</span>
          </div>
        </div>
        <DialogFooter className="justify-center">
          <Button className="h-9 min-w-[120px]" onClick={() => onOpenChange(false)}>
            {t("Close")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* --- Keyboard Shortcuts Dialog --- */

const SHORTCUT_ITEMS = [
  ["Open Archive", "Ctrl+O"],
  ["Create Archive", "Ctrl+N"],
  ["Filter Entries", "Ctrl+F"],
  ["Select All", "Ctrl+A"],
  ["Copy Selected Path", "Ctrl+C"],
  ["Toggle Sidebar", "Ctrl+B"],
  ["Toggle Quick Look Preview", "Space"],
  ["Hard Refresh", "Alt+Shift+R"],
  ["Open Settings", "Ctrl+,"],
  ["Back / Forward", "Alt+Left / Alt+Right"],
  ["Up One Folder", "Backspace"],
  ["Clear Filter or Selection", "Esc"],
] as const;

export function ShortcutsDialog({
  open,
  onOpenChange,
  language,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  language: LanguageCode;
}) {
  const t = (key: string) => tr(language, key);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("Keyboard Shortcuts")}</DialogTitle>
          <DialogDescription>
            {t("Navigate archives, preview entries, and control RustyRAR quickly from your keyboard.")}
          </DialogDescription>
        </DialogHeader>
        <div className="mt-3 flex flex-col divide-y divide-[var(--rr-line)] rounded-[var(--rr-r-8)] border border-[var(--rr-line)] bg-[var(--rr-surface)]">
          {SHORTCUT_ITEMS.map(([label, keys]) => (
            <div key={label} className="flex items-center justify-between px-3 py-2 text-[12px]">
              <span className="text-foreground">{t(label)}</span>
              <Keycap>{keys}</Keycap>
            </div>
          ))}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t("Close")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* --- Archive Info Dialog --- */

export function ArchiveInfoDialog({
  open,
  onOpenChange,
  language,
  listing,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  language: LanguageCode;
  listing: ArchiveListing | null;
}) {
  if (!listing) return null;
  const t = (key: string) => tr(language, key);
  const savedRatio =
    listing.totalUncompressed > 0
      ? Math.max(0, Math.round((1 - listing.archiveSize / listing.totalUncompressed) * 1000) / 10)
      : 0;

  const rows: [string, string][] = [
    [t("Archive Name"), basename(listing.archivePath)],
    [t("Format"), listing.formatLabel],
    [t("Files / Folders"), `${listing.entryCount} / ${listing.folderCount}`],
    [t("Archive Size"), formatBytes(listing.archiveSize)],
    [t("Uncompressed Size"), formatBytes(listing.totalUncompressed)],
    [t("Compression Ratio"), `${savedRatio.toFixed(1)}%`],
    [t("Encryption"), listing.hasEncryptedEntries ? t("Encrypted") : t("None")],
  ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("Archive Information")}</DialogTitle>
          <DialogDescription className="truncate font-mono text-[11px]">
            {listing.archivePath}
          </DialogDescription>
        </DialogHeader>
        <div className="mt-3 flex flex-col divide-y divide-[var(--rr-line)] rounded-[var(--rr-r-8)] border border-[var(--rr-line)] bg-[var(--rr-surface)]">
          {rows.map(([label, value]) => (
            <div key={label} className="flex items-center justify-between gap-4 px-3 py-2 text-[12px]">
              <span className="text-[var(--rr-text-muted)]">{label}</span>
              <span className="font-mono text-end text-foreground">{value}</span>
            </div>
          ))}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t("Close")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
