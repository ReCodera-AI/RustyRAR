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
  Eye,
  FolderArchive,
  FolderOpen,
  FolderOutput,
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
  Sparkles,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { DensityMode, ThemeMode } from "@/types/archive";

export interface AppMenuProps {
  hasOpenArchive: boolean;
  hasSelection: boolean;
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
  "z-50 min-w-[216px] rounded-[var(--rr-r-12)] border border-[var(--rr-line)] bg-[var(--rr-overlay)] p-1 text-foreground shadow-[var(--rr-elev-menu)] outline-none";

const ITEM_CLS =
  "flex h-[30px] cursor-pointer items-center justify-between gap-4 rounded-[var(--rr-r-8)] px-2.5 text-[13px] outline-none select-none data-[disabled]:pointer-events-none data-[disabled]:opacity-40 data-[highlighted]:bg-[var(--rr-wash)]";

const SUB_TRIGGER_CLS =
  "flex h-[30px] cursor-pointer items-center justify-between gap-4 rounded-[var(--rr-r-8)] px-2.5 text-[13px] font-medium outline-none select-none data-[state=open]:bg-[var(--rr-wash)] data-[highlighted]:bg-[var(--rr-wash)]";

export function AppMenu(props: AppMenuProps) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          aria-label="Open application menu"
          className={cn(
            "inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-[var(--rr-r-8)] border border-[var(--rr-line-strong)] bg-[var(--rr-surface)] px-2.5 text-[12px] font-medium text-foreground shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-colors duration-[120ms]",
            "hover:border-[var(--rr-signal-line)] hover:bg-[var(--rr-wash)] data-[state=open]:border-[var(--rr-signal-line)] data-[state=open]:bg-[var(--rr-signal-wash)] data-[state=open]:text-[var(--rr-signal)]",
          )}
        >
          <MenuIcon className="size-3.5 shrink-0" />
          <span>Menu</span>
          <ChevronDown className="size-3 shrink-0 opacity-70" />
        </button>
      </DropdownMenu.Trigger>

      <DropdownMenu.Portal>
        <DropdownMenu.Content align="start" sideOffset={6} className={CONTENT_CLS}>
          {/* File */}
          <DropdownMenu.Sub>
            <DropdownMenu.SubTrigger className={SUB_TRIGGER_CLS}>
              <span className="flex items-center gap-2">
                <FolderArchive className="size-3.5 text-[var(--rr-text-muted)]" />
                <span>File</span>
              </span>
              <ChevronRight className="size-3.5 text-[var(--rr-text-subtle)]" />
            </DropdownMenu.SubTrigger>
            <DropdownMenu.Portal>
              <DropdownMenu.SubContent sideOffset={6} alignOffset={-4} className={CONTENT_CLS}>
                <MenuItem
                  icon={<FolderOpen className="size-3.5" />}
                  label="Open Archive…"
                  shortcut="Ctrl+O"
                  onSelect={props.onOpenArchive}
                />
                <MenuItem
                  icon={<PackagePlus className="size-3.5" />}
                  label="Create Archive…"
                  shortcut="Ctrl+N"
                  onSelect={props.onCreateArchive}
                />
                <DropdownMenu.Separator className="my-1 h-px bg-[var(--rr-line)]" />
                <MenuItem
                  icon={<Sparkles className="size-3.5" />}
                  label="Smart Extract"
                  disabled={!props.hasOpenArchive || props.busy}
                  onSelect={props.onSmartExtract}
                />
                <MenuItem
                  icon={<FolderOutput className="size-3.5" />}
                  label="Extract to Folder"
                  disabled={!props.hasOpenArchive || props.busy}
                  onSelect={props.onExtractToFolder}
                />
                <MenuItem
                  icon={<HardDriveDownload className="size-3.5" />}
                  label="Extract Here"
                  disabled={!props.hasOpenArchive || props.busy}
                  onSelect={props.onExtractHere}
                />
                <MenuItem
                  icon={<Plus className="size-3.5" />}
                  label="Extract To…"
                  disabled={!props.hasOpenArchive || props.busy}
                  onSelect={props.onExtractCustom}
                />
                <MenuItem
                  icon={<CheckCircle2 className="size-3.5" />}
                  label="Test Archive"
                  disabled={!props.hasOpenArchive || props.busy}
                  onSelect={props.onTestArchive}
                />
                <DropdownMenu.Separator className="my-1 h-px bg-[var(--rr-line)]" />
                <MenuItem
                  icon={<X className="size-3.5" />}
                  label="Close Archive"
                  disabled={!props.hasOpenArchive}
                  onSelect={props.onCloseArchive}
                />
                <MenuItem
                  icon={<Settings className="size-3.5" />}
                  label="Settings…"
                  shortcut="Ctrl+,"
                  onSelect={props.onOpenSettings}
                />
                <DropdownMenu.Separator className="my-1 h-px bg-[var(--rr-line)]" />
                <MenuItem
                  icon={<LogOut className="size-3.5" />}
                  label="Exit"
                  shortcut="Alt+F4"
                  onSelect={props.onExit}
                />
              </DropdownMenu.SubContent>
            </DropdownMenu.Portal>
          </DropdownMenu.Sub>

          {/* Edit */}
          <DropdownMenu.Sub>
            <DropdownMenu.SubTrigger className={SUB_TRIGGER_CLS}>
              <span className="flex items-center gap-2">
                <Copy className="size-3.5 text-[var(--rr-text-muted)]" />
                <span>Edit</span>
              </span>
              <ChevronRight className="size-3.5 text-[var(--rr-text-subtle)]" />
            </DropdownMenu.SubTrigger>
            <DropdownMenu.Portal>
              <DropdownMenu.SubContent sideOffset={6} alignOffset={-4} className={CONTENT_CLS}>
                <MenuItem
                  icon={<Check className="size-3.5" />}
                  label="Select All"
                  shortcut="Ctrl+A"
                  onSelect={props.onSelectAll}
                />
                <MenuItem
                  icon={<X className="size-3.5" />}
                  label="Clear Selection"
                  shortcut="Esc"
                  disabled={!props.hasSelection}
                  onSelect={props.onClearSelection}
                />
                <DropdownMenu.Separator className="my-1 h-px bg-[var(--rr-line)]" />
                <MenuItem
                  icon={<Search className="size-3.5" />}
                  label="Filter Entries"
                  shortcut="Ctrl+F"
                  onSelect={props.onFocusSearch}
                />
                <MenuItem
                  icon={<Copy className="size-3.5" />}
                  label="Copy Selected Path"
                  shortcut="Ctrl+C"
                  disabled={!props.hasSelection}
                  onSelect={props.onCopySelectedPath}
                />
                <DropdownMenu.Separator className="my-1 h-px bg-[var(--rr-line)]" />
                <MenuItem
                  icon={<Lock className="size-3.5" />}
                  label="Enter Archive Password…"
                  disabled={!props.hasOpenArchive}
                  onSelect={props.onEnterPassword}
                />
              </DropdownMenu.SubContent>
            </DropdownMenu.Portal>
          </DropdownMenu.Sub>

          {/* View */}
          <DropdownMenu.Sub>
            <DropdownMenu.SubTrigger className={SUB_TRIGGER_CLS}>
              <span className="flex items-center gap-2">
                <Eye className="size-3.5 text-[var(--rr-text-muted)]" />
                <span>View</span>
              </span>
              <ChevronRight className="size-3.5 text-[var(--rr-text-subtle)]" />
            </DropdownMenu.SubTrigger>
            <DropdownMenu.Portal>
              <DropdownMenu.SubContent sideOffset={6} alignOffset={-4} className={CONTENT_CLS}>
                <MenuItem
                  icon={<Home className="size-3.5" />}
                  label="Welcome Home"
                  onSelect={props.onGoHome}
                />
                <MenuItem
                  icon={<PanelLeft className="size-3.5" />}
                  label={props.sidebarCollapsed ? "Show Sidebar" : "Hide Sidebar"}
                  shortcut="Ctrl+B"
                  onSelect={props.onToggleSidebar}
                />
                <MenuItem
                  icon={<Eye className="size-3.5" />}
                  label={props.previewOpen ? "Hide Preview Pane" : "Show Preview Pane"}
                  shortcut="Space"
                  disabled={!props.hasOpenArchive}
                  onSelect={props.onTogglePreview}
                />
                <DropdownMenu.Separator className="my-1 h-px bg-[var(--rr-line)]" />
                <DropdownMenu.Label className="px-2.5 py-1 text-[11px] font-medium text-[var(--rr-text-subtle)]">
                  Theme
                </DropdownMenu.Label>
                {(
                  [
                    ["light", "Light (Fluent)"],
                    ["dark", "Dark (Near-Black)"],
                    ["gray", "Soft Gray"],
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
                    label={label}
                    onSelect={() => props.onThemeChange(mode)}
                  />
                ))}
                <DropdownMenu.Separator className="my-1 h-px bg-[var(--rr-line)]" />
                <DropdownMenu.Label className="px-2.5 py-1 text-[11px] font-medium text-[var(--rr-text-subtle)]">
                  List Density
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
                    label={label}
                    onSelect={() => props.onDensityChange(d)}
                  />
                ))}
                <DropdownMenu.Separator className="my-1 h-px bg-[var(--rr-line)]" />
                <MenuItem
                  icon={<ArrowLeft className="size-3.5" />}
                  label="Back"
                  shortcut="Alt+Left"
                  disabled={!props.canBack}
                  onSelect={props.onBack}
                />
                <MenuItem
                  icon={<ArrowRight className="size-3.5" />}
                  label="Forward"
                  shortcut="Alt+Right"
                  disabled={!props.canForward}
                  onSelect={props.onForward}
                />
                <MenuItem
                  icon={<ArrowUp className="size-3.5" />}
                  label="Up One Folder"
                  shortcut="Backspace"
                  disabled={!props.canUp}
                  onSelect={props.onUp}
                />
              </DropdownMenu.SubContent>
            </DropdownMenu.Portal>
          </DropdownMenu.Sub>

          {/* Help */}
          <DropdownMenu.Sub>
            <DropdownMenu.SubTrigger className={SUB_TRIGGER_CLS}>
              <span className="flex items-center gap-2">
                <HelpCircle className="size-3.5 text-[var(--rr-text-muted)]" />
                <span>Help</span>
              </span>
              <ChevronRight className="size-3.5 text-[var(--rr-text-subtle)]" />
            </DropdownMenu.SubTrigger>
            <DropdownMenu.Portal>
              <DropdownMenu.SubContent sideOffset={6} alignOffset={-4} className={CONTENT_CLS}>
                <MenuItem
                  icon={<Info className="size-3.5" />}
                  label="About RustyRAR"
                  onSelect={props.onOpenAbout}
                />
                <MenuItem
                  icon={<Keyboard className="size-3.5" />}
                  label="Keyboard Shortcuts"
                  onSelect={props.onOpenShortcuts}
                />
                <MenuItem
                  icon={<RefreshCw className="size-3.5" />}
                  label="Check for Updates…"
                  onSelect={props.onCheckUpdate}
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
