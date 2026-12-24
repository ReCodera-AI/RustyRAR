import React from "react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Eraser,
  ExternalLink,
  Eye,
  FolderArchive,
  FolderOpen,
  FolderOutput,
  Globe,
  HardDriveDownload,
  HelpCircle,
  Home,
  Info,
  Keyboard,
  Lock,
  LogOut,
  Menu as MenuIcon,
  PackagePlus,
  PanelLeft,
  Plus,
  RefreshCw,
  Search,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Terminal,
  Trash2,
  Wrench,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { LANGUAGES, tr, type LanguageCode } from "@/lib/i18n";
import type { DensityMode, ThemeMode } from "@/types/archive";

export interface AppMenuProps {
  language: LanguageCode;
  onLanguageChange: (lang: LanguageCode) => void;
  hasOpenArchive: boolean;
  hasSelection: boolean;
  hasRecentArchives: boolean;
  canBack: boolean;
  canForward: boolean;
  canUp: boolean;
  busy: boolean;
  sidebarCollapsed: boolean;
  previewOpen: boolean;
  theme: ThemeMode;
  density: DensityMode;
  onOpenArchive: () => void;
  onCreateArchive: () => void;
  onSmartExtract: () => void;
  onExtractToFolder: () => void;
  onExtractHere: () => void;
  onExtractCustom: () => void;
  onTestArchive: () => void;
  onCloseArchive: () => void;
  onClearView: () => void;
  onClearRecentArchives: () => void;
  onHardRefresh: () => void;
  onOpenArchiveInfo: () => void;
  onOpenSettings: () => void;
  onExit: () => void;
  onSelectAll: () => void;
  onClearSelection: () => void;
  onFocusSearch: () => void;
  onCopySelectedPath: () => void;
  onEnterPassword: () => void;
  onGoHome: () => void;
  onToggleSidebar: () => void;
  onTogglePreview: () => void;
  onThemeChange: (t: ThemeMode) => void;
  onDensityChange: (d: DensityMode) => void;
  onBack: () => void;
  onForward: () => void;
  onUp: () => void;
  onOpenAbout: () => void;
  onOpenShortcuts: () => void;
  onCheckUpdate: () => void;
}

const CONTENT_CLS =
  "z-50 min-w-[228px] rounded-[var(--rr-r-12)] border border-[var(--rr-line-strong)] bg-[var(--rr-overlay)] p-1 text-foreground shadow-[var(--rr-elev-menu)] outline-none";

const ITEM_CLS =
  "flex h-[30px] cursor-pointer items-center justify-between gap-4 rounded-[var(--rr-r-8)] px-2.5 text-[13px] outline-none select-none data-[disabled]:pointer-events-none data-[disabled]:opacity-40 data-[highlighted]:bg-[var(--rr-wash)]";

const SUB_TRIGGER_CLS =
  "flex h-[30px] cursor-pointer items-center justify-between gap-4 rounded-[var(--rr-r-8)] px-2.5 text-[13px] font-medium outline-none select-none data-[state=open]:bg-[var(--rr-wash)] data-[highlighted]:bg-[var(--rr-wash)]";

export function AppMenu(props: AppMenuProps) {
  const { language } = props;
  const t = (key: string) => tr(language, key);

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          aria-label={t("Menu")}
          className={cn(
            "inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-[var(--rr-r-8)] border border-[var(--rr-line-strong)] bg-[var(--rr-surface)] px-2.5 text-[12px] font-medium text-foreground shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-colors duration-[120ms]",
            "hover:border-[var(--rr-signal-line)] hover:bg-[var(--rr-wash)] data-[state=open]:border-[var(--rr-signal-line)] data-[state=open]:bg-[var(--rr-signal-wash)] data-[state=open]:text-[var(--rr-signal)]",
          )}
        >
          <MenuIcon className="size-3.5 shrink-0" />
          <span>{t("Menu")}</span>
          <ChevronDown className="size-3 shrink-0 opacity-70" />
        </button>
      </DropdownMenu.Trigger>

      <DropdownMenu.Portal>
        <DropdownMenu.Content align="start" sideOffset={6} className={CONTENT_CLS}>
          {/* 1. File */}
          <DropdownMenu.Sub>
            <DropdownMenu.SubTrigger className={SUB_TRIGGER_CLS}>
              <span className="flex items-center gap-2">
                <FolderArchive className="size-3.5 text-[var(--rr-text-muted)]" />
                <span>{t("File")}</span>
              </span>
              <ChevronRight className="size-3.5 text-[var(--rr-text-subtle)] rtl:rotate-180" />
            </DropdownMenu.SubTrigger>
            <DropdownMenu.Portal>
              <DropdownMenu.SubContent sideOffset={6} alignOffset={-4} className={CONTENT_CLS}>
                <MenuItem icon={<FolderOpen className="size-3.5" />} label={t("Open Archive…")} shortcut="Ctrl+O" onSelect={props.onOpenArchive} />
                <MenuItem icon={<PackagePlus className="size-3.5" />} label={t("Create Archive…")} shortcut="Ctrl+N" onSelect={props.onCreateArchive} />
                <DropdownMenu.Separator className="my-1 h-px bg-[var(--rr-line)]" />
                <MenuItem icon={<X className="size-3.5" />} label={t("Close Archive")} disabled={!props.hasOpenArchive} onSelect={props.onCloseArchive} />
                <DropdownMenu.Separator className="my-1 h-px bg-[var(--rr-line)]" />
                <MenuItem icon={<LogOut className="size-3.5" />} label={t("Exit")} shortcut="Alt+F4" onSelect={props.onExit} />
              </DropdownMenu.SubContent>
            </DropdownMenu.Portal>
          </DropdownMenu.Sub>

          {/* 2. Commands */}
          <DropdownMenu.Sub>
            <DropdownMenu.SubTrigger className={SUB_TRIGGER_CLS}>
              <span className="flex items-center gap-2">
                <Terminal className="size-3.5 text-[var(--rr-text-muted)]" />
                <span>{t("Commands")}</span>
              </span>
              <ChevronRight className="size-3.5 text-[var(--rr-text-subtle)] rtl:rotate-180" />
            </DropdownMenu.SubTrigger>
            <DropdownMenu.Portal>
              <DropdownMenu.SubContent sideOffset={6} alignOffset={-4} className={CONTENT_CLS}>
                <MenuItem icon={<HardDriveDownload className="size-3.5" />} label={t("Extract Here")} disabled={!props.hasOpenArchive || props.busy} onSelect={props.onExtractHere} />
                <MenuItem icon={<FolderOutput className="size-3.5" />} label={t("Extract to Folder")} disabled={!props.hasOpenArchive || props.busy} onSelect={props.onExtractToFolder} />
                <MenuItem icon={<Sparkles className="size-3.5" />} label={t("Smart Extract (BandiZip-style)")} disabled={!props.hasOpenArchive || props.busy} onSelect={props.onSmartExtract} />
                <MenuItem icon={<Plus className="size-3.5" />} label={t("Extract To…")} disabled={!props.hasOpenArchive || props.busy} onSelect={props.onExtractCustom} />
                <DropdownMenu.Separator className="my-1 h-px bg-[var(--rr-line)]" />
                <MenuItem icon={<CheckCircle2 className="size-3.5" />} label={t("Test Archive")} disabled={!props.hasOpenArchive || props.busy} onSelect={props.onTestArchive} />
                <MenuItem icon={<Info className="size-3.5" />} label={t("Archive Info…")} disabled={!props.hasOpenArchive} onSelect={props.onOpenArchiveInfo} />
              </DropdownMenu.SubContent>
            </DropdownMenu.Portal>
          </DropdownMenu.Sub>

          {/* 3. Edit */}
          <DropdownMenu.Sub>
            <DropdownMenu.SubTrigger className={SUB_TRIGGER_CLS}>
              <span className="flex items-center gap-2">
                <Copy className="size-3.5 text-[var(--rr-text-muted)]" />
                <span>{t("Edit")}</span>
              </span>
              <ChevronRight className="size-3.5 text-[var(--rr-text-subtle)] rtl:rotate-180" />
            </DropdownMenu.SubTrigger>
            <DropdownMenu.Portal>
              <DropdownMenu.SubContent sideOffset={6} alignOffset={-4} className={CONTENT_CLS}>
                <MenuItem icon={<Check className="size-3.5" />} label={t("Select All")} shortcut="Ctrl+A" onSelect={props.onSelectAll} />
                <MenuItem icon={<X className="size-3.5" />} label={t("Clear Selection")} shortcut="Esc" disabled={!props.hasSelection} onSelect={props.onClearSelection} />
                <DropdownMenu.Separator className="my-1 h-px bg-[var(--rr-line)]" />
                <MenuItem icon={<Search className="size-3.5" />} label={t("Filter Entries")} shortcut="Ctrl+F" onSelect={props.onFocusSearch} />
                <MenuItem icon={<Copy className="size-3.5" />} label={t("Copy Selected Path")} shortcut="Ctrl+C" disabled={!props.hasSelection} onSelect={props.onCopySelectedPath} />
                <DropdownMenu.Separator className="my-1 h-px bg-[var(--rr-line)]" />
                <MenuItem icon={<Lock className="size-3.5" />} label={t("Enter Archive Password…")} disabled={!props.hasOpenArchive} onSelect={props.onEnterPassword} />
              </DropdownMenu.SubContent>
            </DropdownMenu.Portal>
          </DropdownMenu.Sub>

          {/* 4. Tools */}
          <DropdownMenu.Sub>
            <DropdownMenu.SubTrigger className={SUB_TRIGGER_CLS}>
              <span className="flex items-center gap-2">
                <Wrench className="size-3.5 text-[var(--rr-text-muted)]" />
                <span>{t("Tools")}</span>
              </span>
              <ChevronRight className="size-3.5 text-[var(--rr-text-subtle)] rtl:rotate-180" />
            </DropdownMenu.SubTrigger>
            <DropdownMenu.Portal>
              <DropdownMenu.SubContent sideOffset={6} alignOffset={-4} className={CONTENT_CLS}>
                <MenuItem icon={<Eraser className="size-3.5" />} label={t("Clear Current View")} onSelect={props.onClearView} />
                <MenuItem icon={<Trash2 className="size-3.5" />} label={t("Clear Recent Archives")} disabled={!props.hasRecentArchives} onSelect={props.onClearRecentArchives} />
                <DropdownMenu.Separator className="my-1 h-px bg-[var(--rr-line)]" />
                <MenuItem icon={<Search className="size-3.5" />} label={t("Find / Filter Entries")} shortcut="Ctrl+F" onSelect={props.onFocusSearch} />
                <MenuItem icon={<Info className="size-3.5" />} label={t("Archive Info…")} disabled={!props.hasOpenArchive} onSelect={props.onOpenArchiveInfo} />
                <MenuItem icon={<Eye className="size-3.5" />} label={t("Quick Look Preview")} shortcut="Space" disabled={!props.hasOpenArchive} onSelect={props.onTogglePreview} />
              </DropdownMenu.SubContent>
            </DropdownMenu.Portal>
          </DropdownMenu.Sub>

          {/* 5. View */}
          <DropdownMenu.Sub>
            <DropdownMenu.SubTrigger className={SUB_TRIGGER_CLS}>
              <span className="flex items-center gap-2">
                <Eye className="size-3.5 text-[var(--rr-text-muted)]" />
                <span>{t("View")}</span>
              </span>
              <ChevronRight className="size-3.5 text-[var(--rr-text-subtle)] rtl:rotate-180" />
            </DropdownMenu.SubTrigger>
            <DropdownMenu.Portal>
              <DropdownMenu.SubContent sideOffset={6} alignOffset={-4} className={CONTENT_CLS}>
                <MenuItem icon={<Home className="size-3.5" />} label={t("Welcome Home")} onSelect={props.onGoHome} />
                <MenuItem icon={<PanelLeft className="size-3.5" />} label={t(props.sidebarCollapsed ? "Show Sidebar" : "Hide Sidebar")} shortcut="Ctrl+B" onSelect={props.onToggleSidebar} />
                <MenuItem icon={<Eye className="size-3.5" />} label={t(props.previewOpen ? "Hide Preview Pane" : "Show Preview Pane")} shortcut="Space" disabled={!props.hasOpenArchive} onSelect={props.onTogglePreview} />
                <DropdownMenu.Separator className="my-1 h-px bg-[var(--rr-line)]" />
                <DropdownMenu.Label className="px-2.5 py-1 text-[11px] font-medium text-[var(--rr-text-subtle)]">
                  {t("List Density")}
                </DropdownMenu.Label>
                {(
                  [
                    ["compact", "Compact"],
                    ["standard", "Standard"],
                    ["comfortable", "Comfortable"],
                  ] as const
                ).map(([d, label]) => (
                  <MenuItem
                    key={d}
                    icon={
                      props.density === d ? (
                        <Check className="size-3.5 text-[var(--rr-signal)]" />
                      ) : (
                        <span className="inline-block size-3.5" />
                      )
                    }
                    label={t(label)}
                    onSelect={() => props.onDensityChange(d)}
                  />
                ))}
                <DropdownMenu.Separator className="my-1 h-px bg-[var(--rr-line)]" />
                <MenuItem icon={<ArrowLeft className="size-3.5 rtl:rotate-180" />} label={t("Back")} shortcut="Alt+Left" disabled={!props.canBack} onSelect={props.onBack} />
                <MenuItem icon={<ArrowRight className="size-3.5 rtl:rotate-180" />} label={t("Forward")} shortcut="Alt+Right" disabled={!props.canForward} onSelect={props.onForward} />
                <MenuItem icon={<ArrowUp className="size-3.5" />} label={t("Up One Folder")} shortcut="Backspace" disabled={!props.canUp} onSelect={props.onUp} />
                <DropdownMenu.Separator className="my-1 h-px bg-[var(--rr-line)]" />
                <MenuItem icon={<RefreshCw className="size-3.5" />} label={t("Hard Refresh")} shortcut="Alt+Shift+R" onSelect={props.onHardRefresh} />
              </DropdownMenu.SubContent>
            </DropdownMenu.Portal>
          </DropdownMenu.Sub>

          {/* 6. Options (Settings, Theme, Language submenu matching upstream) */}
          <DropdownMenu.Sub>
            <DropdownMenu.SubTrigger className={SUB_TRIGGER_CLS}>
              <span className="flex items-center gap-2">
                <SlidersHorizontal className="size-3.5 text-[var(--rr-text-muted)]" />
                <span>{t("Options")}</span>
              </span>
              <ChevronRight className="size-3.5 text-[var(--rr-text-subtle)] rtl:rotate-180" />
            </DropdownMenu.SubTrigger>
            <DropdownMenu.Portal>
              <DropdownMenu.SubContent sideOffset={6} alignOffset={-4} className={CONTENT_CLS}>
                <MenuItem icon={<Settings className="size-3.5" />} label={t("Settings…")} shortcut="Ctrl+," onSelect={props.onOpenSettings} />
                <DropdownMenu.Separator className="my-1 h-px bg-[var(--rr-line)]" />
                <DropdownMenu.Label className="px-2.5 py-1 text-[11px] font-medium text-[var(--rr-text-subtle)]">
                  {t("Theme")}
                </DropdownMenu.Label>
                {(
                  [
                    ["dark", "Dark Theme"],
                    ["light", "Light Theme (Classic)"],
                    ["gray", "Soft Gray Theme"],
                  ] as const
                ).map(([mode, label]) => (
                  <MenuItem
                    key={mode}
                    icon={
                      props.theme === mode ? (
                        <Check className="size-3.5 text-[var(--rr-signal)]" />
                      ) : (
                        <span className="inline-block size-3.5" />
                      )
                    }
                    label={t(label)}
                    onSelect={() => props.onThemeChange(mode)}
                  />
                ))}
                <DropdownMenu.Separator className="my-1 h-px bg-[var(--rr-line)]" />
                <DropdownMenu.Sub>
                  <DropdownMenu.SubTrigger className={SUB_TRIGGER_CLS}>
                    <span className="flex items-center gap-2">
                      <Globe className="size-3.5 text-[var(--rr-text-muted)]" />
                      <span>{t("Language:")}</span>
                    </span>
                    <ChevronRight className="size-3.5 text-[var(--rr-text-subtle)] rtl:rotate-180" />
                  </DropdownMenu.SubTrigger>
                  <DropdownMenu.Portal>
                    <DropdownMenu.SubContent sideOffset={6} alignOffset={-4} className={CONTENT_CLS}>
                      {LANGUAGES.map((opt) => (
                        <MenuItem
                          key={opt.code}
                          icon={
                            language === opt.code ? (
                              <Check className="size-3.5 text-[var(--rr-signal)]" />
                            ) : (
                              <span className="inline-block size-3.5" />
                            )
                          }
                          label={opt.label}
                          onSelect={() => props.onLanguageChange(opt.code)}
                        />
                      ))}
                    </DropdownMenu.SubContent>
                  </DropdownMenu.Portal>
                </DropdownMenu.Sub>
              </DropdownMenu.SubContent>
            </DropdownMenu.Portal>
          </DropdownMenu.Sub>

          <DropdownMenu.Separator className="my-1 h-px bg-[var(--rr-line)]" />

          {/* 7. Help */}
          <DropdownMenu.Sub>
            <DropdownMenu.SubTrigger className={SUB_TRIGGER_CLS}>
              <span className="flex items-center gap-2">
                <HelpCircle className="size-3.5 text-[var(--rr-text-muted)]" />
                <span>{t("Help")}</span>
              </span>
              <ChevronRight className="size-3.5 text-[var(--rr-text-subtle)] rtl:rotate-180" />
            </DropdownMenu.SubTrigger>
            <DropdownMenu.Portal>
              <DropdownMenu.SubContent sideOffset={6} alignOffset={-4} className={CONTENT_CLS}>
                <MenuItem icon={<Info className="size-3.5" />} label={t("About RustyRAR")} onSelect={props.onOpenAbout} />
                <MenuItem icon={<Keyboard className="size-3.5" />} label={t("Keyboard Shortcuts")} onSelect={props.onOpenShortcuts} />
                <MenuItem icon={<RefreshCw className="size-3.5" />} label={t("Check for Updates…")} onSelect={props.onCheckUpdate} />
                <DropdownMenu.Separator className="my-1 h-px bg-[var(--rr-line)]" />
                <MenuItem
                  icon={<ExternalLink className="size-3.5" />}
                  label={t("GitHub Repository")}
                  onSelect={() => {
                    window.open("https://github.com/ReCodera-AI/RustyRAR", "_blank", "noopener,noreferrer");
                  }}
                />
              </DropdownMenu.SubContent>
            </DropdownMenu.Portal>
          </DropdownMenu.Sub>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

function MenuItem({
  icon,
  label,
  shortcut,
  disabled,
  onSelect,
}: {
  icon: React.ReactNode;
  label: string;
  shortcut?: string;
  disabled?: boolean;
  onSelect: () => void;
}) {
  return (
    <DropdownMenu.Item disabled={disabled} onSelect={onSelect} className={ITEM_CLS}>
      <span className="flex items-center gap-2.5">
        <span className="text-[var(--rr-text-muted)]">{icon}</span>
        <span>{label}</span>
      </span>
      {shortcut ? (
        <span className="font-mono text-[11px] text-[var(--rr-text-subtle)]">{shortcut}</span>
      ) : null}
    </DropdownMenu.Item>
  );
}
