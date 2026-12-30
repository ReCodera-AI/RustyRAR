import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { TooltipProvider } from "@/components/ui/primitives";
import { TitleBar } from "@/components/TitleBar";
import { AddressBar } from "@/components/AddressBar";
import { ask } from "@tauri-apps/plugin-dialog";
import { QuickActionBar } from "@/components/QuickActionBar";
import { Sidebar, type EntryFilterKind } from "@/components/Sidebar";
import { Toolbar } from "@/components/Toolbar";
import {
  ArchiveTable,
  type DisplayArchiveRow,
  type SortDir,
  type SortField,
} from "@/components/ArchiveTable";
import { PreviewPane } from "@/components/PreviewPane";
import { WelcomeView } from "@/components/WelcomeView";
import { OperationCenter, type ActiveJobMeta } from "@/components/OperationCenter";
import {
  AboutDialog,
  ArchiveInfoDialog,
  CreateArchiveDialog,
  ExtractDialog,
  PasswordDialog,
  SettingsDialog,
  ShortcutsDialog,
} from "@/components/Dialogs";
import {
  cancelJob,
  checkForUpdate,
  detectRarExe,
  deleteZipEntries,
  filterExistingPaths,
  getAppVersion,
  getContextMenuStatus,
  getQuickPlaces,
  getQuickCloseDelay,
  setQuickCloseDelay,
  getStartupAction,
  getStartupArchive,
  installUpdate,
  isArchiveFile,
  listArchive,
  listDiskDirectory,
  nativeStartDragOut,
  onJobFinished,
  onJobProgress,
  onWindowFileDrop,
  openFolderInExplorer,
  pickArchiveToOpen,
  prepareDragOut,
  previewArchiveEntry,
  setContextMenuEnabled,
  setJobPaused,
  setWindowMode,
  startAddEntries,
  startCreate,
  startExtract,
  startTest,
  windowControls,
} from "@/lib/tauri";
import { basename, dirname, formatBytes, stripArchiveExtension } from "@/lib/format";
import { getLanguageDir, normalizeLanguage, tr, type LanguageCode } from "@/lib/i18n";
import type {
  ArchiveEntry,
  ArchiveListing,
  ContextMenuStatus,
  DensityMode,
  DiskItem,
  ExtractTarget,
  JobFinishedPayload,
  PreviewContent,
  ProgressEvent,
  QuickPlace,
  ThemeMode,
  UpdateInfo,
} from "@/types/archive";

interface HistoryFrame {
  kind: "archive" | "disk";
  path: string;
  subPath?: string;
}

const RECENT_STORAGE_KEY = "rustyrar.recentArchives";
const THEME_STORAGE_KEY = "rustyrar.theme";
const DENSITY_STORAGE_KEY = "rustyrar.density";
const RAR_EXE_STORAGE_KEY = "rustyrar.rarExePath";
const LANGUAGE_STORAGE_KEY = "rustyrar.language";

type PendingRetryJob =
  | {
      kind: "extract";
      archivePath: string;
      target: ExtractTarget;
      overwrite: boolean;
      selectedEntries: string[];
    }
  | { kind: "test"; archivePath: string }
  | { kind: "open"; archivePath: string };

function computeSmartExtractTarget(listing: ArchiveListing): ExtractTarget {
  const top = new Set<string>();
  for (const e of listing.entries) {
    const clean = e.path.replace(/^[/\\]+/, "");
    const first = clean.split(/[/\\]/).find((s) => s.length > 0);
    if (first) {
      top.add(first);
      if (top.size > 1) return { mode: "to_folder" };
    }
  }
  return top.size === 1 ? { mode: "here" } : { mode: "to_folder" };
}

export function App() {
  const [theme, setTheme] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === "dark" || saved === "gray" || saved === "light") return saved;
    return "dark";
  });
  const [density, setDensity] = useState<DensityMode>(() => {
    const saved = localStorage.getItem(DENSITY_STORAGE_KEY);
    if (saved === "compact" || saved === "comfortable" || saved === "standard") return saved;
    return "standard";
  });
  const [language, setLanguage] = useState<LanguageCode>(() => {
    return normalizeLanguage(localStorage.getItem(LANGUAGE_STORAGE_KEY)) ?? "en";
  });

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [quickPlaces, setQuickPlaces] = useState<QuickPlace[]>([]);
  const [recentArchives, setRecentArchives] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(RECENT_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

  // Explorer state
  const [listing, setListing] = useState<ArchiveListing | null>(null);
  const [archiveSubPath, setArchiveSubPath] = useState("");
  const [archivePassword, setArchivePassword] = useState<string | null>(null);
  const [diskPath, setDiskPath] = useState<string | null>(null);
  const [diskItems, setDiskItems] = useState<DiskItem[]>([]);

  const [history, setHistory] = useState<HistoryFrame[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);

  const [searchQuery, setSearchQuery] = useState("");
  const [entryFilter, setEntryFilter] = useState<EntryFilterKind>("all");
  const [sortField, setSortField] = useState<SortField>("name");
  const [sortDir, setSortDir] = useState<SortDir>("asc");

  const [selectedPaths, setSelectedPaths] = useState<Set<string>>(new Set());
  const [focusedPath, setFocusedPath] = useState<string | null>(null);
  const [lastSelectedAnchor, setLastSelectedAnchor] = useState<string | null>(null);

  // Preview state
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewEntry, setPreviewEntry] = useState<ArchiveEntry | null>(null);
  const [previewContent, setPreviewContent] = useState<PreviewContent | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);

  // Job / Operation Center state
  const [activeJobId, setActiveJobId] = useState<number | null>(null);
  const [activeJobMeta, setActiveJobMeta] = useState<ActiveJobMeta | null>(null);
  const [lastJobMeta, setLastJobMeta] = useState<ActiveJobMeta | null>(null);
  const [standaloneMode, setStandaloneMode] = useState(false);
  const [quickCloseDelay, setQuickCloseDelayState] = useState(3);

  const [jobInBackground, setJobInBackground] = useState(false);
  const [jobProgress, setJobProgress] = useState<ProgressEvent | null>(null);
  const [lastOutcome, setLastOutcome] = useState<JobFinishedPayload | null>(null);

  const pendingActionRef = useRef<string | null>(null);
  const startupStartedRef = useRef(false);
  const activeJobRetryRef = useRef<PendingRetryJob | null>(null);
  const historyIndexRef = useRef(-1);
  const activeArchiveRef = useRef<string | null>(null);
  const listingRef = useRef<ArchiveListing | null>(null);

  // Dialogs
  const [createOpen, setCreateOpen] = useState(false);
  const [createInputs, setCreateInputs] = useState<string[]>([]);
  const [extractOpen, setExtractOpen] = useState(false);
  const [passwordPromptOpen, setPasswordPromptOpen] = useState(false);
  const [passwordPromptErr, setPasswordPromptErr] = useState<string | null>(null);
  const [pendingPasswordTarget, setPendingPasswordTarget] = useState<PendingRetryJob | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [archiveInfoOpen, setArchiveInfoOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [rarExePath, setRarExePath] = useState<string>(() => localStorage.getItem(RAR_EXE_STORAGE_KEY) ?? "");
  const [contextMenuStatus, setContextMenuStatus] = useState<ContextMenuStatus>({
    supported: false,
    enabled: false,
    executable: null,
  });
  const [appVersion, setAppVersion] = useState("0.3.19");
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [installingUpdate, setInstallingUpdate] = useState(false);
  const [updateError, setUpdateError] = useState<string | null>(null);
  const [dropHover, setDropHover] = useState(false);
  const [bannerError, setBannerError] = useState<string | null>(null);

  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  }, [theme]);

  useEffect(() => {
    document.documentElement.setAttribute("data-density", density);
    localStorage.setItem(DENSITY_STORAGE_KEY, density);
  }, [density]);

  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = getLanguageDir(language);
    localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
  }, [language]);

  useEffect(() => {
    localStorage.setItem(RAR_EXE_STORAGE_KEY, rarExePath);
  }, [rarExePath]);

  useEffect(() => {
    historyIndexRef.current = historyIndex;
  }, [historyIndex]);

  useEffect(() => {
    listingRef.current = listing;
  }, [listing]);

  const recordRecentArchive = useCallback((path: string) => {
    setRecentArchives((prev) => {
      const next = [path, ...prev.filter((p) => p !== path)].slice(0, 10);
      localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  const removeRecentArchive = useCallback((path: string) => {
    setRecentArchives((prev) => {
      const next = prev.filter((p) => p !== path);
      if (next.length === 0) localStorage.removeItem(RECENT_STORAGE_KEY);
      else localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  const clearRecentArchives = useCallback(() => {
    setRecentArchives([]);
    localStorage.removeItem(RECENT_STORAGE_KEY);
  }, []);

  const handleHardRefresh = useCallback(async () => {
    setBannerError(null);
    setSearchQuery("");
    setSelectedPaths(new Set());
    try {
      const raw = localStorage.getItem(RECENT_STORAGE_KEY);
      if (raw) {
        const stored = JSON.parse(raw) as string[];
        const valid = await filterExistingPaths(stored);
        if (valid.length === 0) localStorage.removeItem(RECENT_STORAGE_KEY);
        else localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(valid));
      }
    } catch {
      // Ignore storage parsing errors during reload
    }
    window.location.reload();
  }, []);

  // Suppress default WebView2 browser context menu outside editable inputs
  useEffect(() => {
    const onContextMenu = (ev: MouseEvent) => {
      const el = ev.target as HTMLElement | null;
      if (
        el &&
        (el.tagName === "INPUT" ||
          el.tagName === "TEXTAREA" ||
          el.isContentEditable ||
          Boolean(el.closest("[contenteditable='true']")))
      ) {
        return;
      }
      ev.preventDefault();
    };
    window.addEventListener("contextmenu", onContextMenu);
    return () => window.removeEventListener("contextmenu", onContextMenu);
  }, []);

  const pushHistory = useCallback((frame: HistoryFrame) => {
    const idx = historyIndexRef.current;
    setHistory((prev) => [...prev.slice(0, idx + 1), frame]);
    historyIndexRef.current = idx + 1;
    setHistoryIndex(idx + 1);
  }, []);

  const openDiskFolder = useCallback(
    async (path: string, recordHist = true) => {
      setBannerError(null);
      try {
        const items = await listDiskDirectory(path);
        setListing(null);
        setArchiveSubPath("");
        setArchivePassword(null);
        setPreviewEntry(null);
        setPreviewContent(null);
        setDiskPath(path);
        setDiskItems(items);
        setSelectedPaths(new Set());
        setFocusedPath(null);
        setSearchQuery("");
        if (recordHist) {
          pushHistory({ kind: "disk", path });
        }
      } catch (err) {
        setBannerError(String((err as { message?: string })?.message ?? err));
      }
    },
    [pushHistory],
  );

  const openArchive = useCallback(
    async (path: string, password: string | null = null, recordHist = true, initialSubPath = "") => {
      setBannerError(null);
      try {
        const data = await listArchive(path, password);
        setListing(data);
        setArchiveSubPath(initialSubPath);
        setArchivePassword(password);
        setDiskPath(null);
        setDiskItems([]);
        setSelectedPaths(new Set());
        setFocusedPath(null);
        setPreviewEntry(null);
        setPreviewContent(null);
        setEntryFilter("all");
        setSearchQuery("");
        recordRecentArchive(path);
        if (recordHist) {
          pushHistory({ kind: "archive", path, subPath: initialSubPath });
        }
      } catch (err) {
        const e = err as { code?: string; message?: string };
        if (e?.code === "password_required" || e?.code === "invalid_password") {
          setPendingPasswordTarget({ kind: "open", archivePath: path });
          setPasswordPromptErr(
            e.code === "invalid_password" ? "Incorrect password. Try again." : null,
          );
          setPasswordPromptOpen(true);
        } else {
          setBannerError(e?.message ?? String(err));
        }
      }
    },
    [pushHistory, recordRecentArchive],
  );

  const openArchiveRef = useRef(openArchive);
  openArchiveRef.current = openArchive;
  const openDiskFolderRef = useRef(openDiskFolder);
  openDiskFolderRef.current = openDiskFolder;

  // Startup initialization + Tauri event listeners
  useEffect(() => {
    let disposed = false;
    let unlistenProgress: (() => void) | null = null;
    let unlistenFinished: (() => void) | null = null;
    let unlistenDrop: (() => void) | null = null;

    (async () => {
      const pUnlisten = await onJobProgress((payload) => {
        setJobProgress(payload.progress);
      });
      if (disposed) {
        pUnlisten();
        return;
      }
      unlistenProgress = pUnlisten;

      const fUnlisten = await onJobFinished((payload) => {
        setActiveJobId(null);
        setActiveJobMeta((prev) => {
          if (prev) setLastJobMeta(prev);
          return null;
        });
        setJobInBackground(false);
        setJobProgress(null);
        setLastOutcome(payload);
        if (!payload.ok) pendingActionRef.current = null;
        if (payload.ok && pendingActionRef.current === "added") {
          pendingActionRef.current = null;
          const p = activeArchiveRef.current;
          if (p) void openArchiveRef.current(p, null, false);
        } else if (payload.ok && payload.summary && pendingActionRef.current === "open_created") {
          pendingActionRef.current = null;
          void openArchiveRef.current(payload.summary.outputPath);
        } else if (!payload.ok && (payload.errorCode === "password_required" || payload.errorCode === "invalid_password")) {
          const retry = activeJobRetryRef.current;
          if (retry) {
            setPendingPasswordTarget(retry);
            setPasswordPromptErr(
              payload.errorCode === "invalid_password" ? "Incorrect password. Try again." : null,
            );
            setPasswordPromptOpen(true);
          }
        }
      });
      if (disposed) {
        fUnlisten();
        return;
      }
      unlistenFinished = fUnlisten;

      const dUnlisten = await onWindowFileDrop(async (paths, type) => {
        if (type === "enter" || type === "over") {
          setDropHover(true);
          return;
        }
        setDropHover(false);
        if (type !== "drop" || paths.length === 0) return;

        const archivePaths: string[] = [];
        const filePaths: string[] = [];
        for (const p of paths) {
          if (await isArchiveFile(p)) {
            archivePaths.push(p);
          } else {
            filePaths.push(p);
          }
        }

        if (archivePaths.length > 0) {
          await openArchiveRef.current(archivePaths[0]);
          return;
        }
        if (filePaths.length === 0) return;

        const current = listingRef.current;
        if (current && (current.format === "zip" || current.format === "seven_z")) {
          const label = basename(current.archivePath);
          if (
            window.confirm(
              `Add ${filePaths.length} item${filePaths.length === 1 ? "" : "s"} to ${label}?`,
            )
          ) {
            await handleAddEntries(filePaths);
          }
        } else {
          setCreateInputs(paths);
          setCreateOpen(true);
        }
      });
      if (disposed) {
        dUnlisten();
        return;
      }
      unlistenDrop = dUnlisten;

      if (startupStartedRef.current) return;
      startupStartedRef.current = true;

      try {
        const [places, startup, startupAction, ctx, ver, detectedRar, delay] = await Promise.all([
          getQuickPlaces(),
          getStartupArchive(),
          getStartupAction(),
          getContextMenuStatus(),
          getAppVersion(),
          detectRarExe(),
          getQuickCloseDelay(),
        ]);
        if (disposed) return;
        setQuickPlaces(places);
        setContextMenuStatus(ctx);
        setAppVersion(ver);
        if (detectedRar && !localStorage.getItem(RAR_EXE_STORAGE_KEY)) {
          setRarExePath(detectedRar);
        }

        // Auto-prune missing/deleted recent archive paths (e.g., ghost entries)
        try {
          const rawRecent = localStorage.getItem(RECENT_STORAGE_KEY);
          if (rawRecent) {
            const parsed = JSON.parse(rawRecent) as string[];
            if (Array.isArray(parsed) && parsed.length > 0) {
              const existing = await filterExistingPaths(parsed);
              if (!disposed && existing.length !== parsed.length) {
                setRecentArchives(existing);
                if (existing.length === 0) localStorage.removeItem(RECENT_STORAGE_KEY);
                else localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(existing));
              }
            }
          }
        } catch {
          // Ignore malformed storage
        }
        setQuickCloseDelayState(delay);

        // Silent background update check (fails quietly when offline)
        void checkForUpdate()
          .then((info) => {
            if (!disposed) setUpdateInfo(info);
          })
          .catch(() => {});

        if (startupAction) {
          if (startupAction.kind === "addToArchive") {
            const firstInput = startupAction.inputs[0];
            if (firstInput) {
              const parent = dirname(firstInput);
              if (parent) {
                void openDiskFolderRef.current(parent);
              }
            }
            setCreateInputs(startupAction.inputs);
            setCreateOpen(true);
          } else if (startupAction.kind === "extractHere" || startupAction.kind === "extractToFolder") {
            setStandaloneMode(true);
            const archivePath = startupAction.archivePath;
            const parent = dirname(archivePath);
            if (parent) {
              void openDiskFolderRef.current(parent);
            }
            const target: ExtractTarget =
              startupAction.kind === "extractHere" ? { mode: "here" } : { mode: "to_folder" };
            activeJobRetryRef.current = {
              kind: "extract",
              archivePath,
              target,
              overwrite: true,
              selectedEntries: [],
            };
            const destLabel =
              startupAction.kind === "extractHere"
                ? parent
                : `${parent}\\${stripArchiveExtension(basename(archivePath))}`;
            const meta: ActiveJobMeta = {
              operation: "extract",
              sourcePath: archivePath,
              destinationLabel: destLabel,
            };
            setJobInBackground(false);
            setActiveJobMeta(meta);
            setLastJobMeta(meta);
            const jobId = await startExtract({
              archivePath,
              target,
              password: null,
              selectedEntries: [],
              overwrite: true,
            });
            setActiveJobId(jobId);
          } else if (startupAction.kind === "smartExtract") {
            setStandaloneMode(true);
            const archivePath = startupAction.archivePath;
            const parent = dirname(archivePath);
            if (parent) {
              void openDiskFolderRef.current(parent);
            }
            let target: ExtractTarget = { mode: "to_folder" };
            try {
              const inspected = await listArchive(archivePath, null);
              target = computeSmartExtractTarget(inspected);
            } catch {
              target = { mode: "to_folder" };
            }
            activeJobRetryRef.current = {
              kind: "extract",
              archivePath,
              target,
              overwrite: true,
              selectedEntries: [],
            };
            const destLabel =
              target.mode === "here"
                ? parent
                : `${parent}\\${stripArchiveExtension(basename(archivePath))}`;
            const meta: ActiveJobMeta = {
              operation: "extract",
              sourcePath: archivePath,
              destinationLabel: destLabel,
            };
            setJobInBackground(false);
            setActiveJobMeta(meta);
            setLastJobMeta(meta);
            const jobId = await startExtract({
              archivePath,
              target,
              password: null,
              selectedEntries: [],
              overwrite: true,
            });
            setActiveJobId(jobId);
          } else if (startupAction.kind === "createZip" || startupAction.kind === "createArchive") {
            setStandaloneMode(true);
            const fmt = startupAction.kind === "createArchive" ? startupAction.format : "zip";
            const parent = dirname(startupAction.outputPath);
            if (parent) {
              void openDiskFolderRef.current(parent);
            }
            activeJobRetryRef.current = null;
            pendingActionRef.current = "open_created";
            const meta: ActiveJobMeta = {
              operation: "create",
              sourcePath: startupAction.outputPath,
              destinationLabel: `${startupAction.inputs.length} item(s) · ${fmt.toUpperCase()}`,
            };
            setJobInBackground(false);
            setActiveJobMeta(meta);
            setLastJobMeta(meta);
            const jobId = await startCreate(
              {
                inputs: startupAction.inputs,
                outputPath: startupAction.outputPath,
                format: fmt,
                level: "normal",
                password: null,
                threads: 0,
              },
              localStorage.getItem(RAR_EXE_STORAGE_KEY),
            );
            setActiveJobId(jobId);
          }
        } else if (startup) {
          await openArchiveRef.current(startup);
        }
      } catch (err) {
        setActiveJobMeta(null);
        setBannerError(String((err as { message?: string })?.message ?? err));
      }
    })();

    return () => {
      disposed = true;
      unlistenProgress?.();
      unlistenFinished?.();
      unlistenDrop?.();
    };
  }, []);

  // Derive visible entries for the active archive folder (or flattened search)
  const visibleArchiveRows = useMemo<DisplayArchiveRow[]>(() => {
    if (!listing) return [];
    const q = searchQuery.trim().toLowerCase();
    const rows: DisplayArchiveRow[] = [];
    const seenSubDirs = new Set<string>();

    if (q.length > 0 || entryFilter !== "all") {
      for (const e of listing.entries) {
        if (entryFilter === "files" && e.isDir) continue;
        if (entryFilter === "folders" && !e.isDir) continue;
        if (entryFilter === "encrypted" && !e.encrypted) continue;
        if (q && !e.path.toLowerCase().includes(q) && !e.name.toLowerCase().includes(q)) {
          continue;
        }
        rows.push({ entry: e, syntheticDir: false });
      }
      return rows;
    }

    const prefix = archiveSubPath ? `${archiveSubPath}/` : "";
    for (const e of listing.entries) {
      if (!e.path.startsWith(prefix)) continue;
      const rest = e.path.slice(prefix.length);
      if (!rest) continue;

      const slashIdx = rest.indexOf("/");
      if (slashIdx === -1) {
        if (e.isDir) {
          seenSubDirs.add(e.path);
        }
        rows.push({ entry: e, syntheticDir: false });
      } else {
        const folderName = rest.slice(0, slashIdx);
        const folderPath = `${prefix}${folderName}`;
        if (!seenSubDirs.has(folderPath)) {
          seenSubDirs.add(folderPath);
          const realFolder = listing.entries.find((x) => x.path === folderPath && x.isDir);
          rows.push({
            entry: realFolder ?? {
              path: folderPath,
              name: folderName,
              parent: archiveSubPath,
              isDir: true,
              size: 0,
              compressedSize: null,
              ratio: null,
              modified: null,
              encrypted: false,
              method: null,
              crc32: null,
            },
            syntheticDir: !realFolder,
          });
        }
      }
    }

    return rows;
  }, [listing, archiveSubPath, searchQuery, entryFilter]);

  const visibleDiskItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return diskItems;
    return diskItems.filter((item) => item.name.toLowerCase().includes(q));
  }, [diskItems, searchQuery]);

  const loadPreview = useCallback(
    async (entry: ArchiveEntry) => {
      if (!listing) return;
      setPreviewOpen(true);
      setPreviewEntry(entry);
      if (entry.isDir) {
        setPreviewContent(null);
        setPreviewError(null);
        return;
      }
      setPreviewLoading(true);
      setPreviewError(null);
      try {
        const res = await previewArchiveEntry(listing.archivePath, entry.path, archivePassword);
        setPreviewContent(res);
      } catch (err) {
        const e = err as { message?: string };
        setPreviewError(e?.message ?? String(err));
        setPreviewContent(null);
      } finally {
        setPreviewLoading(false);
      }
    },
    [listing, archivePassword],
  );

  const handleSelectRow = (path: string, mode: "single" | "toggle" | "range") => {
    const orderedPaths = listing
      ? visibleArchiveRows.map((r) => r.entry.path)
      : visibleDiskItems.map((d) => d.path);

    if (mode === "single") {
      setSelectedPaths(new Set([path]));
      setFocusedPath(path);
      setLastSelectedAnchor(path);
      if (listing && previewOpen) {
        const found = visibleArchiveRows.find((r) => r.entry.path === path);
        if (found) loadPreview(found.entry);
      }
    } else if (mode === "toggle") {
      setSelectedPaths((prev) => {
        const next = new Set(prev);
        if (next.has(path)) next.delete(path);
        else next.add(path);
        return next;
      });
      setFocusedPath(path);
      setLastSelectedAnchor(path);
    } else if (mode === "range") {
      const anchor = lastSelectedAnchor ?? orderedPaths[0];
      const a = orderedPaths.indexOf(anchor);
      const b = orderedPaths.indexOf(path);
      if (a >= 0 && b >= 0) {
        const [lo, hi] = a < b ? [a, b] : [b, a];
        setSelectedPaths(new Set(orderedPaths.slice(lo, hi + 1)));
      } else {
        setSelectedPaths(new Set([path]));
      }
      setFocusedPath(path);
    }
  };

  const navigateArchiveSubPath = (subPath: string) => {
    if (!listing) return;
    setArchiveSubPath(subPath);
    setSelectedPaths(new Set());
    setFocusedPath(null);
    pushHistory({ kind: "archive", path: listing.archivePath, subPath });
  };

  const goBack = useCallback(() => {
    if (historyIndex <= 0) return;
    const target = history[historyIndex - 1];
    historyIndexRef.current = historyIndex - 1;
    setHistoryIndex(historyIndex - 1);
    if (target.kind === "disk") {
      void openDiskFolder(target.path, false);
    } else if (listing?.archivePath === target.path) {
      setArchiveSubPath(target.subPath ?? "");
    } else {
      void openArchive(target.path, archivePassword, false, target.subPath ?? "");
    }
  }, [historyIndex, history, listing, archivePassword, openDiskFolder, openArchive]);

  const goForward = useCallback(() => {
    if (historyIndex >= history.length - 1) return;
    const target = history[historyIndex + 1];
    historyIndexRef.current = historyIndex + 1;
    setHistoryIndex(historyIndex + 1);
    if (target.kind === "disk") {
      void openDiskFolder(target.path, false);
    } else if (listing?.archivePath === target.path) {
      setArchiveSubPath(target.subPath ?? "");
    } else {
      void openArchive(target.path, archivePassword, false, target.subPath ?? "");
    }
  }, [historyIndex, history, listing, archivePassword, openDiskFolder, openArchive]);

  const goUp = () => {
    if (listing) {
      if (!archiveSubPath) return;
      const parts = archiveSubPath.split("/").filter(Boolean);
      parts.pop();
      navigateArchiveSubPath(parts.join("/"));
    } else if (diskPath) {
      const parent = dirname(diskPath);
      if (parent && parent !== diskPath) {
        openDiskFolder(parent);
      }
    }
  };

  const runExtract = async (
    target: ExtractTarget,
    overwrite = true,
    overridePassword: string | null = archivePassword,
    specificEntries?: string[],
    archivePathOverride?: string,
  ) => {
    const archivePath = archivePathOverride ?? listing?.archivePath;
    if (!archivePath) return;
    if (listing && listing.archivePath === archivePath &&
        listing.totalUncompressed >= 100 * 1024 * 1024 &&
        listing.totalUncompressed >= Math.max(1, listing.archiveSize) * 100 &&
        !window.confirm("This archive expands to " + formatBytes(listing.totalUncompressed) +
          ". Its high compression ratio may exhaust disk space. Continue extracting?")) return;
    setLastOutcome(null);
    setBannerError(null);
    try {
      const selected = specificEntries ?? Array.from(selectedPaths);
      const parent = dirname(archivePath);
      const destinationLabel =
        target.mode === "custom"
          ? target.path
          : target.mode === "here"
            ? parent
            : `${parent}\\${stripArchiveExtension(basename(archivePath))}`;
      activeJobRetryRef.current = {
        kind: "extract",
        archivePath,
        target,
        overwrite,
        selectedEntries: selected,
      };
      setJobInBackground(false);
      setActiveJobMeta({
        operation: "extract",
        sourcePath: archivePath,
        destinationLabel,
      });
      const jobId = await startExtract({
        archivePath,
        target,
        password: overridePassword,
        selectedEntries: selected,
        overwrite,
      });
      setActiveJobId(jobId);
    } catch (err) {
      setActiveJobMeta(null);
      setBannerError(String((err as { message?: string })?.message ?? err));
    }
  };

  const runTest = async (overridePassword: string | null = archivePassword, archivePathOverride?: string) => {
    const archivePath = archivePathOverride ?? listing?.archivePath;
    if (!archivePath) return;
    setLastOutcome(null);
    setBannerError(null);
    try {
      activeJobRetryRef.current = { kind: "test", archivePath };
      setJobInBackground(false);
      setActiveJobMeta({
        operation: "test",
        sourcePath: archivePath,
        destinationLabel: "CRC & integrity verification",
      });
      const jobId = await startTest(archivePath, overridePassword);
      setActiveJobId(jobId);
    } catch (err) {
      setActiveJobMeta(null);
      setBannerError(String((err as { message?: string })?.message ?? err));
    }
  };

  const handleAddEntries = async (inputs: string[]) => {
    const current = listingRef.current;
    if (!current || inputs.length === 0) return;
    setLastOutcome(null);
    setBannerError(null);
    try {
      activeArchiveRef.current = current.archivePath;
      setJobInBackground(false);
      setActiveJobMeta({
        operation: "add",
        sourcePath: current.archivePath,
        destinationLabel: basename(current.archivePath),
      });
      pendingActionRef.current = "added";
      const jobId = await startAddEntries(current.archivePath, inputs);
      setActiveJobId(jobId);
    } catch (err) {
      pendingActionRef.current = null;
      setBannerError(String((err as { message?: string })?.message ?? err));
    }
  };

  const handleDragOutEntries = async (paths: string[]) => {
    if (!listing || paths.length === 0) return;
    try {
      const extractedPaths = await prepareDragOut(listing.archivePath, paths, archivePassword);
      await nativeStartDragOut(extractedPaths);
    } catch (err) {
      setBannerError(String((err as { message?: string })?.message ?? err));
    }
  };

  const goHome = useCallback(() => {
    setListing(null);
    setArchiveSubPath("");
    setArchivePassword(null);
    setDiskPath(null);
    setDiskItems([]);
    setSelectedPaths(new Set());
    setFocusedPath(null);
    setPreviewOpen(false);
    setPreviewEntry(null);
    setPreviewContent(null);
    setSearchQuery("");
    setBannerError(null);
  }, []);

  const copySelectedPaths = useCallback(() => {
    const items = Array.from(selectedPaths);
    if (items.length === 0) return;
    void navigator.clipboard?.writeText(items.join("\n"));
  }, [selectedPaths]);

  const handleOpenCreateDialog = useCallback(() => {
    if (diskPath && selectedPaths.size > 0) {
      setCreateInputs(Array.from(selectedPaths));
    } else {
      setCreateInputs([]);
    }
    setCreateOpen(true);
  }, [diskPath, selectedPaths]);

  const handleCheckUpdate = useCallback(async () => {
    setCheckingUpdate(true);
    setUpdateError(null);
    try {
      const info = await checkForUpdate();
      setUpdateInfo(info);
    } catch (err) {
      setUpdateError(String((err as { message?: string })?.message ?? err));
    } finally {
      setCheckingUpdate(false);
    }
  }, []);

  // Global keyboard shortcuts & Arke-style list cursor navigation
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      const targetTag = (ev.target as HTMLElement | null)?.tagName;
      const inInput = targetTag === "INPUT" || targetTag === "TEXTAREA";

      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "f") {
        ev.preventDefault();
        searchInputRef.current?.focus();
      } else if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "o") {
        ev.preventDefault();
        pickArchiveToOpen().then((p) => { if (p) void openArchive(p); });
      } else if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "n") {
        ev.preventDefault();
        handleOpenCreateDialog();
      } else if (ev.altKey && ev.shiftKey && ev.key.toLowerCase() === "r") {
        ev.preventDefault();
        void handleHardRefresh();
      } else if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "b") {
        ev.preventDefault();
        setSidebarCollapsed((c) => !c);
      } else if ((ev.ctrlKey || ev.metaKey) && ev.key === ",") {
        ev.preventDefault();
        setSettingsOpen(true);
      } else if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "c" && !inInput) {
        if (selectedPaths.size > 0) {
          ev.preventDefault();
          copySelectedPaths();
        }
      } else if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "a" && !inInput) {
        ev.preventDefault();
        const allPaths = listing
          ? visibleArchiveRows.map((r) => r.entry.path)
          : visibleDiskItems.map((d) => d.path);
        setSelectedPaths(new Set(allPaths));
      } else if ((ev.key === "ArrowDown" || ev.key === "ArrowUp") && !inInput) {
        const ordered = listing
          ? visibleArchiveRows.map((r) => r.entry.path)
          : visibleDiskItems.map((d) => d.path);
        if (ordered.length === 0) return;
        ev.preventDefault();
        const curIdx = focusedPath ? ordered.indexOf(focusedPath) : -1;
        const nextIdx =
          ev.key === "ArrowDown"
            ? Math.min(ordered.length - 1, curIdx + 1)
            : curIdx <= 0
              ? 0
              : curIdx - 1;
        const nextPath = ordered[nextIdx];
        setFocusedPath(nextPath);
        setSelectedPaths(new Set([nextPath]));
        setLastSelectedAnchor(nextPath);
        if (listing && previewOpen) {
          const found = visibleArchiveRows.find((r) => r.entry.path === nextPath);
          if (found) loadPreview(found.entry);
        }
      } else if (ev.key === "Enter" && !inInput && focusedPath) {
        ev.preventDefault();
        if (listing) {
          const row = visibleArchiveRows.find((r) => r.entry.path === focusedPath);
          if (row) {
            if (row.entry.isDir) navigateArchiveSubPath(row.entry.path);
            else loadPreview(row.entry);
          }
        } else {
          const item = visibleDiskItems.find((d) => d.path === focusedPath);
          if (item) {
            if (item.isDir) openDiskFolder(item.path);
            else if (item.isArchive) openArchive(item.path);
          }
        }
      } else if (ev.key === " " && !inInput) {
        if (listing && focusedPath) {
          ev.preventDefault();
          const row = visibleArchiveRows.find((r) => r.entry.path === focusedPath);
          if (row && !row.entry.isDir) {
            if (previewOpen && previewEntry?.path === row.entry.path) {
              setPreviewOpen(false);
            } else {
              loadPreview(row.entry);
            }
          }
        }
      } else if (ev.altKey && ev.key === "ArrowLeft" && !inInput) {
        ev.preventDefault();
        goBack();
      } else if (ev.altKey && ev.key === "ArrowRight" && !inInput) {
        ev.preventDefault();
        goForward();
      } else if (ev.key === "Backspace" && !inInput) {
        ev.preventDefault();
        goUp();
      } else if (ev.key === "Escape" && !inInput) {
        if (searchQuery) setSearchQuery("");
        else setSelectedPaths(new Set());
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [
    listing,
    focusedPath,
    visibleArchiveRows,
    visibleDiskItems,
    previewOpen,
    previewEntry,
    searchQuery,
    loadPreview,
    openArchive,
    openDiskFolder,
    goBack,
    goForward,
    handleOpenCreateDialog,
    handleHardRefresh,
    copySelectedPaths,
    selectedPaths,
  ]);

  const cycleTheme = () => {
    setTheme((t) => (t === "light" ? "dark" : t === "dark" ? "gray" : "light"));
  };

  const selectedSizeSum = useMemo(() => {
    if (listing) {
      return visibleArchiveRows
        .filter((r) => selectedPaths.has(r.entry.path) && !r.entry.isDir)
        .reduce((acc, r) => acc + r.entry.size, 0);
    }
    return visibleDiskItems
      .filter((d) => selectedPaths.has(d.path) && !d.isDir)
      .reduce((acc, d) => acc + d.size, 0);
  }, [listing, visibleArchiveRows, visibleDiskItems, selectedPaths]);

  const [deleting, setDeleting] = useState(false);
  const selectedRow = selectedPaths.size === 1
    ? visibleArchiveRows.find((row) => selectedPaths.has(row.entry.path))
    : undefined;
  const canDelete = listing?.format === "zip" && !listing.hasEncryptedEntries &&
    (listing.volumeCount ?? 1) === 1 && /\.zip$/i.test(listing.archivePath) &&
    selectedPaths.size > 0 &&
    visibleArchiveRows.filter((row) => selectedPaths.has(row.entry.path)).length === selectedPaths.size;
  const deleteSelected = async () => {
    if (!listing || !canDelete || deleting || activeJobId !== null) return;
    const entries = Array.from(selectedPaths);
    setDeleting(true);
    try {
      const message = [
        tr(language, "Delete selected entries and their contents?"),
        ...entries.slice(0, 5).map((name) => "• " + name),
        ...(entries.length > 5 ? ["…"] : []),
        tr(language, "Backup") + ": " + listing.archivePath + ".bak",
      ].join("\n");
      if (!(await ask(message, { title: tr(language, "Delete"), kind: "warning" }))) return;
      await deleteZipEntries(listing, entries);
      if (listingRef.current === listing) {
        await openArchive(listing.archivePath, null, false, archiveSubPath);
      }
    } catch (err) {
      setBannerError((err as { message?: string })?.message ?? String(err));
    } finally {
      setDeleting(false);
    }
  };

  const focusSearch = () => {
    searchInputRef.current?.focus();
    searchInputRef.current?.select();
  };
  const navigateAddress = async (raw: string) => {
    const path = raw.replace(/^"(.*)"$/, "$1");
    const normalized = path.replace(/\\/g, "/");
    const base = listing?.archivePath.replace(/\\/g, "/");
    if (base && listing && (normalized === base || normalized.startsWith(base + "/"))) {
      const sub = normalized.slice(base.length).split("/").filter(Boolean).join("/");
      if (sub && !listing.entries.some((e) => (e.isDir && e.path === sub) || e.path.startsWith(sub + "/"))) {
        setBannerError(tr(language, "Folder not found"));
        return;
      }
      setBannerError(null);
      setSearchQuery("");
      setEntryFilter("all");
      navigateArchiveSubPath(sub);
      return;
    }
    try {
      if (await isArchiveFile(path)) await openArchive(path);
      else await openDiskFolder(path);
    } catch (err) {
      setBannerError((err as { message?: string })?.message ?? String(err));
    }
  };

  const canUp = listing ? archiveSubPath.length > 0 : Boolean(diskPath && dirname(diskPath) !== diskPath);

  if (standaloneMode) {
    return (
      <TooltipProvider>
        <OperationCenter
          standalone
          closeDelay={quickCloseDelay}
          activeJobId={activeJobId}
          jobMeta={activeJobMeta ?? lastJobMeta}
          progress={jobProgress}
          lastOutcome={lastOutcome}
          inBackground={false}
          onToggleBackground={() => void windowControls.minimize()}
          onTogglePause={(id, paused) => {
            void setJobPaused(id, paused);
          }}
          onCancel={(id) => {
            void cancelJob(id);
          }}
          onDismissOutcome={() => setLastOutcome(null)}
          onMinimizeWindow={() => void windowControls.minimize()}
          onCloseWindow={() => void windowControls.close()}
          onOpenFolder={(p) => {
            void openFolderInExplorer(p);
          }}
          onOpenFullApp={() => {
            setStandaloneMode(false);
            void setWindowMode(false);
          }}
        />
        <PasswordDialog
          open={passwordPromptOpen}
          archiveName={pendingPasswordTarget ? basename(pendingPasswordTarget.archivePath) : "archive"}
          errorMessage={passwordPromptErr}
          onOpenChange={setPasswordPromptOpen}
          onSubmit={async (pw) => {
            setPasswordPromptOpen(false);
            if (!pendingPasswordTarget) return;
            setArchivePassword(pw);
            if (pendingPasswordTarget.kind === "extract") {
              void runExtract(
                pendingPasswordTarget.target,
                pendingPasswordTarget.overwrite,
                pw,
                pendingPasswordTarget.selectedEntries,
                pendingPasswordTarget.archivePath,
              );
            } else if (pendingPasswordTarget.kind === "test") {
              void runTest(pw, pendingPasswordTarget.archivePath);
            } else {
              await openArchive(pendingPasswordTarget.archivePath, pw);
            }
          }}
        />
      </TooltipProvider>
    );
  }

  return (
    <TooltipProvider>
      <div className="flex h-screen w-screen flex-col overflow-hidden bg-[var(--rr-frame)] text-foreground">
        <TitleBar
          appVersion={appVersion}
          language={language}
          onLanguageChange={setLanguage}
          onGoHome={goHome}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchInputRef={searchInputRef}
          theme={theme}
          onCycleTheme={cycleTheme}
          onHardRefresh={() => void handleHardRefresh()}
          sidebarCollapsed={sidebarCollapsed}
          onToggleSidebar={() => setSidebarCollapsed((c) => !c)}
          onOpenSettings={() => setSettingsOpen(true)}
          onOpenAbout={() => setAboutOpen(true)}
          menuProps={{
            language,
            onLanguageChange: setLanguage,
            hasOpenArchive: Boolean(listing),
            hasSelection: selectedPaths.size > 0,
            hasRecentArchives: recentArchives.length > 0,
            canBack: historyIndex > 0,
            canForward: historyIndex < history.length - 1,
            canUp,
            busy: activeJobId !== null,
            sidebarCollapsed,
            previewOpen,
            theme,
            density,
            onOpenArchive: () => {
              void pickArchiveToOpen().then((p) => {
                if (p) void openArchive(p);
              });
            },
            onCreateArchive: handleOpenCreateDialog,
            onSmartExtract: () => {
              if (!listing) return;
              void runExtract(computeSmartExtractTarget(listing), true, archivePassword, []);
            },
            onExtractToFolder: () => void runExtract({ mode: "to_folder" }),
            onExtractHere: () => void runExtract({ mode: "here" }),
            onExtractCustom: () => setExtractOpen(true),
            onTestArchive: () => void runTest(),
            onCloseArchive: goHome,
            onClearView: goHome,
            onClearRecentArchives: clearRecentArchives,
            onHardRefresh: () => void handleHardRefresh(),
            onOpenArchiveInfo: () => {
              if (listing) setArchiveInfoOpen(true);
              else setAboutOpen(true);
            },
            onOpenSettings: () => setSettingsOpen(true),
            onExit: () => void windowControls.close(),
            onSelectAll: () => {
              const allPaths = listing
                ? visibleArchiveRows.map((r) => r.entry.path)
                : visibleDiskItems.map((d) => d.path);
              setSelectedPaths(new Set(allPaths));
            },
            onClearSelection: () => setSelectedPaths(new Set()),
            onFocusSearch: () => searchInputRef.current?.focus(),
            onCopySelectedPath: copySelectedPaths,
            onEnterPassword: () => {
              if (!listing) return;
              setPendingPasswordTarget({ kind: "open", archivePath: listing.archivePath });
              setPasswordPromptErr(null);
              setPasswordPromptOpen(true);
            },
            onGoHome: goHome,
            onToggleSidebar: () => setSidebarCollapsed((c) => !c),
            onTogglePreview: () => {
              if (previewOpen) {
                setPreviewOpen(false);
              } else if (listing) {
                setPreviewOpen(true);
                const firstSel = Array.from(selectedPaths)[0];
                const found = visibleArchiveRows.find((r) => r.entry.path === firstSel);
                if (found) void loadPreview(found.entry);
              }
            },
            onThemeChange: setTheme,
            onDensityChange: setDensity,
            onBack: goBack,
            onForward: goForward,
            onUp: goUp,
            onOpenAbout: () => setAboutOpen(true),
            onOpenShortcuts: () => setShortcutsOpen(true),
            onCheckUpdate: () => {
              setSettingsOpen(true);
              void handleCheckUpdate();
            },
          }}
        />

        <QuickActionBar
          language={language}
          hasOpenArchive={Boolean(listing)}
          canView={Boolean(selectedRow)}
          canDelete={canDelete}
          onView={() => { if (selectedRow) void loadPreview(selectedRow.entry); }}
          onDelete={() => void deleteSelected()}
          onFind={focusSearch}
          busy={activeJobId !== null || deleting}
          hasUpdate={Boolean(updateInfo?.updateAvailable)}
          sidebarCollapsed={sidebarCollapsed}
          onAdd={handleOpenCreateDialog}
          onOpen={() => {
            void pickArchiveToOpen().then((p) => {
              if (p) void openArchive(p);
            });
          }}
          onExtractTo={() => setExtractOpen(true)}
          onSmartExtract={() => {
            if (!listing) return;
            void runExtract(computeSmartExtractTarget(listing), true, archivePassword, []);
          }}
          onTest={() => void runTest()}
          onInfo={() => {
            if (listing) setArchiveInfoOpen(true);
            else setAboutOpen(true);
          }}
          onSettings={() => setSettingsOpen(true)}
          onHardRefresh={() => void handleHardRefresh()}
          onCycleTheme={cycleTheme}
          onToggleSidebar={() => setSidebarCollapsed((c) => !c)}
          onOpenAbout={() => setAboutOpen(true)}
        />

        <AddressBar
          language={language}
          canBack={historyIndex > 0}
          canForward={historyIndex < history.length - 1}
          canUp={canUp}
          onBack={goBack}
          onForward={goForward}
          onUp={goUp}
          path={listing
            ? listing.archivePath + (archiveSubPath ? "/" + archiveSubPath : "")
            : diskPath ?? ""}
          recent={Array.from(new Set(history.map((item) => item.path).reverse())).slice(0, 12)}
          onNavigate={(path) => void navigateAddress(path)}
          onFind={focusSearch}
        />

        <div className="flex min-h-0 flex-1">
          <Sidebar
            language={language}
            collapsed={sidebarCollapsed}
            onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
            quickPlaces={quickPlaces}
            activeDiskPath={diskPath}
            activeArchivePath={listing?.archivePath ?? null}
            recentArchives={recentArchives}
            onGoHome={goHome}
            onOpenDiskPlace={(p) => openDiskFolder(p)}
            onOpenArchive={(p) => openArchive(p)}
            onRemoveRecentArchive={removeRecentArchive}
            onClearRecentArchives={clearRecentArchives}
            onShowInExplorer={(p) => void openFolderInExplorer(p)}
            onOpenArchiveDialog={() => {
              void pickArchiveToOpen().then((p) => {
                if (p) void openArchive(p);
              });
            }}
            onCreateArchiveDialog={handleOpenCreateDialog}
            onHardRefresh={() => void handleHardRefresh()}
            entryFilter={entryFilter}
            onChangeFilter={setEntryFilter}
            hasOpenArchive={Boolean(listing)}
          />

          {/* Arke Raised Paper Sheet */}
          <main
            className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-[var(--rr-r-paper)] bg-[var(--rr-paper)] shadow-[var(--rr-elev-paper)]"
            style={{
              marginInlineEnd: "var(--rr-paper-gap)",
              marginBottom: "var(--rr-paper-gap)",
            }}
          >
            {listing || diskPath ? (
              <Toolbar
                language={language}
                listing={listing}
                archiveSubPath={archiveSubPath}
                diskPath={diskPath}
                selectedCount={selectedPaths.size}
                previewOpen={previewOpen}
                onNavigateArchiveSubPath={navigateArchiveSubPath}
                onNavigateDiskPath={(p) => openDiskFolder(p)}
                onOpenArchiveDialog={() => pickArchiveToOpen().then((p) => { if (p) void openArchive(p); })}
                onOpenCreateDialog={() => {
                  if (diskPath && selectedPaths.size > 0) {
                    setCreateInputs(Array.from(selectedPaths));
                  } else {
                    setCreateInputs([]);
                  }
                  setCreateOpen(true);
                }}
                onExtractHere={() => runExtract({ mode: "here" })}
                onExtractToFolder={() => runExtract({ mode: "to_folder" })}
                onSmartExtract={() => {
                  if (!listing) return;
                  void runExtract(computeSmartExtractTarget(listing), true, archivePassword, []);
                }}
                onExtractCustom={() => setExtractOpen(true)}
                onTestArchive={() => void runTest()}
                onTogglePreview={() => {
                  if (previewOpen) {
                    setPreviewOpen(false);
                  } else {
                    setPreviewOpen(true);
                    const firstSel = Array.from(selectedPaths)[0];
                    const found = visibleArchiveRows.find((r) => r.entry.path === firstSel);
                    if (found) loadPreview(found.entry);
                  }
                }}
                onEnterPassword={() => {
                  if (!listing) return;
                  setPendingPasswordTarget({ kind: "open", archivePath: listing.archivePath });
                  setPasswordPromptErr(null);
                  setPasswordPromptOpen(true);
                }}
                busy={activeJobId !== null || deleting}
              />
            ) : null}

            {bannerError ? (
              <div className="flex items-center justify-between border-b border-[var(--rr-line)] bg-[var(--rr-danger-surface)] px-3 py-1.5 text-[12px] text-foreground">
                <span className="truncate">{bannerError}</span>
                <button
                  type="button"
                  onClick={() => setBannerError(null)}
                  className="ml-2 cursor-pointer text-[12px] font-medium underline"
                >
                  Dismiss
                </button>
              </div>
            ) : null}

            <div className="flex min-h-0 flex-1 overflow-hidden">
              {!listing && !diskPath ? (
                <WelcomeView
                  language={language}
                  appVersion={appVersion}
                  recentArchives={recentArchives}
                  quickPlaces={quickPlaces}
                  dropHover={dropHover}
                  onOpenArchiveDialog={() =>
                    pickArchiveToOpen().then((p) => {
                      if (p) void openArchive(p);
                    })
                  }
                  onOpenCreateDialog={() => {
                    setCreateInputs([]);
                    setCreateOpen(true);
                  }}
                  onOpenRecentArchive={(p) => void openArchive(p)}
                  onRemoveRecentArchive={removeRecentArchive}
                  onClearRecentArchives={clearRecentArchives}
                  onShowInExplorer={(p) => void openFolderInExplorer(p)}
                  onOpenDiskPlace={(p) => void openDiskFolder(p)}
                  onHardRefresh={() => void handleHardRefresh()}
                  onOpenShortcuts={() => setShortcutsOpen(true)}
                  onOpenSettings={() => setSettingsOpen(true)}
                />
              ) : (
                <ArchiveTable
                language={language}
                mode={listing ? "archive" : diskPath ? "disk" : "empty"}
                archiveRows={visibleArchiveRows}
                diskItems={visibleDiskItems}
                selectedPaths={selectedPaths}
                focusedPath={focusedPath}
                sortField={sortField}
                sortDir={sortDir}
                onSortChange={(f) => {
                  if (sortField === f) {
                    setSortDir((d) => (d === "asc" ? "desc" : "asc"));
                  } else {
                    setSortField(f);
                    setSortDir("asc");
                  }
                }}
                onSelectRow={handleSelectRow}
                onOpenArchiveEntry={(row) => {
                  if (row.entry.isDir) {
                    navigateArchiveSubPath(row.entry.path);
                  } else {
                    loadPreview(row.entry);
                  }
                }}
                onOpenDiskItem={(item) => {
                  if (item.isDir) {
                    openDiskFolder(item.path);
                  } else if (item.isArchive) {
                    openArchive(item.path);
                  } else {
                    setCreateInputs([item.path]);
                    setCreateOpen(true);
                  }
                }}
                onExtractSelectedToFolder={() => runExtract({ mode: "to_folder" })}
                onExtractSelectedHere={() => runExtract({ mode: "here" })}
                onSmartExtract={() => {
                  if (!listing) return;
                  void runExtract(computeSmartExtractTarget(listing), true, archivePassword, []);
                }}
                onPreviewEntry={loadPreview}
                onDragOutEntries={handleDragOutEntries}
                onCreateFromDiskSelection={() => {
                  setCreateInputs(Array.from(selectedPaths));
                  setCreateOpen(true);
                }}
                onOpenArchiveDialog={() => pickArchiveToOpen().then((p) => { if (p) void openArchive(p); })}
                onOpenCreateDialog={() => {
                  setCreateInputs([]);
                  setCreateOpen(true);
                }}
                onHardRefresh={() => void handleHardRefresh()}
                onOpenSettings={() => setSettingsOpen(true)}
                isSearchActive={searchQuery.trim().length > 0 || entryFilter !== "all"}
                dropHover={dropHover}
              />
              )}

              {listing && previewOpen ? (
                <PreviewPane
                  entry={previewEntry}
                  preview={previewContent}
                  loading={previewLoading}
                  error={previewError}
                  onClose={() => setPreviewOpen(false)}
                  onExtractEntry={(entry) =>
                    runExtract({ mode: "to_folder" }, true, archivePassword, [entry.path])
                  }
                  onEnterPassword={() => {
                    setPendingPasswordTarget({ kind: "open", archivePath: listing.archivePath });
                    setPasswordPromptErr(null);
                    setPasswordPromptOpen(true);
                  }}
                />
              ) : null}
            </div>

            {/* Arke Status Chip Strip */}
            <footer className="flex h-7 shrink-0 items-center justify-between border-t border-[var(--rr-line)] px-3 text-[12px] tabular-nums text-[var(--rr-text-muted)]">
              <div className="flex items-center gap-3">
                {listing ? (
                  <>
                    <span>
                      {visibleArchiveRows.length} items ({listing.entryCount} files, {listing.folderCount} folders)
                    </span>
                    {selectedPaths.size > 0 ? (
                      <span className="text-foreground">
                        {selectedPaths.size} selected ({formatBytes(selectedSizeSum)})
                      </span>
                    ) : null}
                  </>
                ) : diskPath ? (
                  <>
                    <span>{visibleDiskItems.length} items</span>
                    {selectedPaths.size > 0 ? (
                      <span className="text-foreground">
                        {selectedPaths.size} selected ({formatBytes(selectedSizeSum)})
                      </span>
                    ) : null}
                  </>
                ) : (
                  <span>{tr(language, "Ready")}</span>
                )}
              </div>

              <div className="flex items-center gap-3">
                {listing ? (
                  <span>
                    Archive: {formatBytes(listing.archiveSize)} · Uncompressed: {formatBytes(listing.totalUncompressed)}
                  </span>
                ) : (
                  <span>{tr(language, "Drag files here to compress or extract")}</span>
                )}
              </div>
            </footer>
          </main>
        </div>

        <OperationCenter
          activeJobId={activeJobId}
          jobMeta={activeJobMeta}
          progress={jobProgress}
          lastOutcome={lastOutcome}
          inBackground={jobInBackground}
          onToggleBackground={() => setJobInBackground((b) => !b)}
          onTogglePause={(id, paused) => {
            void setJobPaused(id, paused);
          }}
          onCancel={(id) => {
            void cancelJob(id);
          }}
          onDismissOutcome={() => setLastOutcome(null)}
        />

        <CreateArchiveDialog
          open={createOpen}
          initialInputs={createInputs}
          rarExePath={rarExePath}
          onOpenSettings={() => setSettingsOpen(true)}
          onOpenChange={setCreateOpen}
          onConfirm={async (opts) => {
            setLastOutcome(null);
            setBannerError(null);
            try {
              activeJobRetryRef.current = null;
              pendingActionRef.current = "open_created";
              setJobInBackground(false);
              setActiveJobMeta({
                operation: "create",
                sourcePath: opts.outputPath,
                destinationLabel: `${opts.inputs.length} item(s) · ${opts.format.toUpperCase()}`,
              });
              const jobId = await startCreate(opts, rarExePath);
              setActiveJobId(jobId);
            } catch (err) {
              pendingActionRef.current = null;
              setActiveJobMeta(null);
              setBannerError(String((err as { message?: string })?.message ?? err));
            }
          }}
        />

        {listing ? (
          <ExtractDialog
            open={extractOpen}
            archivePath={listing.archivePath}
            selectedCount={selectedPaths.size}
            onOpenChange={setExtractOpen}
            onConfirm={(target, overwrite, pw) => runExtract(target, overwrite, pw ?? archivePassword)}
          />
        ) : null}

        <PasswordDialog
          open={passwordPromptOpen}
          archiveName={pendingPasswordTarget ? basename(pendingPasswordTarget.archivePath) : "archive"}
          errorMessage={passwordPromptErr}
          onOpenChange={setPasswordPromptOpen}
          onSubmit={async (pw) => {
            setPasswordPromptOpen(false);
            if (!pendingPasswordTarget) return;
            setArchivePassword(pw);
            if (pendingPasswordTarget.kind === "extract") {
              void runExtract(
                pendingPasswordTarget.target,
                pendingPasswordTarget.overwrite,
                pw,
                pendingPasswordTarget.selectedEntries,
                pendingPasswordTarget.archivePath,
              );
            } else if (pendingPasswordTarget.kind === "test") {
              void runTest(pw, pendingPasswordTarget.archivePath);
            } else {
              await openArchive(pendingPasswordTarget.archivePath, pw);
            }
          }}
        />

        <SettingsDialog
          open={settingsOpen}
          onOpenChange={setSettingsOpen}
          language={language}
          onLanguageChange={setLanguage}
          theme={theme}
          onThemeChange={setTheme}
          density={density}
          onDensityChange={setDensity}
          rarExePath={rarExePath}
          onRarExePathChange={setRarExePath}
          contextMenuStatus={contextMenuStatus}
          onToggleContextMenu={async (enable) => {
            const next = await setContextMenuEnabled(enable);
            setContextMenuStatus(next);
          }}
          quickCloseDelay={quickCloseDelay}
          onQuickCloseDelayChange={(secs) => {
            setQuickCloseDelayState(secs);
            void setQuickCloseDelay(secs);
          }}
          appVersion={appVersion}
          updateInfo={updateInfo}
          checkingUpdate={checkingUpdate}
          installingUpdate={installingUpdate}
          updateError={updateError}
          onCheckUpdate={handleCheckUpdate}
          onInstallUpdate={async () => {
            if (!updateInfo?.installerUrl || !updateInfo.installerName) return;
            setInstallingUpdate(true);
            setUpdateError(null);
            try {
              await installUpdate(updateInfo.installerUrl, updateInfo.installerName);
            } catch (err) {
              setUpdateError(String((err as { message?: string })?.message ?? err));
              setInstallingUpdate(false);
            }
          }}
        />

        <AboutDialog
          open={aboutOpen}
          onOpenChange={setAboutOpen}
          language={language}
          appVersion={appVersion}
        />

        <ArchiveInfoDialog
          open={archiveInfoOpen}
          onOpenChange={setArchiveInfoOpen}
          language={language}
          listing={listing}
        />

        <ShortcutsDialog
          open={shortcutsOpen}
          onOpenChange={setShortcutsOpen}
          language={language}
        />
      </div>
    </TooltipProvider>
  );
}
