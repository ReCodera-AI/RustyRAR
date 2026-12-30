import React from "react";
import * as ContextMenu from "@radix-ui/react-context-menu";
import {
  Check,
  Eye,
  Trash2,
  Search,
  Contrast,
  FolderOpen,
  FolderOutput,
  Info,
  Maximize2,
  Minus,
  PanelLeft,
  Plus,
  RefreshCw,
  Settings,
  Zap,
} from "lucide-react";
import { SimpleTooltip } from "@/components/ui/primitives";
import { windowControls } from "@/lib/tauri";
import { cn } from "@/lib/utils";
import { tr, type LanguageCode } from "@/lib/i18n";

interface QuickActionBarProps {
  language: LanguageCode;
  hasOpenArchive: boolean;
  busy: boolean;
  hasUpdate: boolean;
  sidebarCollapsed: boolean;
  onAdd: () => void;
  onOpen: () => void;
  onExtractTo: () => void;
  onSmartExtract: () => void;
  onTest: () => void;
  canView: boolean;
  canDelete: boolean;
  onView: () => void;
  onDelete: () => void;
  onFind: () => void;
  onInfo: () => void;
  onSettings: () => void;
  onHardRefresh: () => void;
  onCycleTheme: () => void;
  onToggleSidebar: () => void;
  onOpenAbout: () => void;
}

export function QuickActionBar({
  language,
  hasOpenArchive,
  busy,
  hasUpdate,
  sidebarCollapsed,
  onAdd,
  onOpen,
  onExtractTo,
  onSmartExtract,
  onTest,
  canView, canDelete, onView, onDelete, onFind,
  onInfo,
  onSettings,
  onHardRefresh,
  onCycleTheme,
  onToggleSidebar,
  onOpenAbout,
}: QuickActionBarProps) {
  const t = (key: string) => tr(language, key);

  return (
    <ContextMenu.Root>
      <ContextMenu.Trigger asChild>
        <div
          role="toolbar"
          aria-label="Quick actions"
          className="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-[var(--rr-line)] bg-[var(--rr-frame)] px-3.5 select-none"
        >
      {/* Left/Start Group: Add, Open | Extract To, Smart Extract, Test, View, Delete */}
      <div className="flex items-center gap-1.5">
        <ActionIconButton
          label={tr(language, "Add")}
          description={tr(language, "Create a new compressed archive")}
          shortcut="Ctrl+N"
          disabled={busy}
          accentClass="text-[#fb923c]"
          icon={<Plus className="size-[21px] stroke-[2.2]" />}
          onClick={onAdd}
        />
        <ActionIconButton
          label={tr(language, "Open")}
          description={tr(language, "Open an existing archive file")}
          shortcut="Ctrl+O"
          disabled={busy}
          accentClass="text-[#eab308]"
          icon={<FolderOpen className="size-[20px]" />}
          onClick={onOpen}
        />

        <div className="mx-1.5 h-5 w-px bg-[var(--rr-line-strong)]" aria-hidden="true" />

        <ActionIconButton
          label={tr(language, "Extract To")}
          description={tr(
            language,
            hasOpenArchive
              ? "Choose destination folder and extraction options"
              : "Open an archive first to extract",
          )}
          disabled={!hasOpenArchive || busy}
          accentClass="text-[#60a5fa]"
          icon={<FolderOutput className="size-[20px]" />}
          onClick={onExtractTo}
        />
        <ActionIconButton
          label={tr(language, "Smart Extract")}
          description={tr(
            language,
            hasOpenArchive
              ? "Extract here for a single root item, or into a subfolder"
              : "Open an archive first to run Smart Extract",
          )}
          disabled={!hasOpenArchive || busy}
          accentClass="text-[#34d399]"
          icon={<Zap className="size-[20px]" />}
          onClick={onSmartExtract}
        />
        <ActionIconButton
          label={tr(language, "Test")}
          description={tr(
            language,
            hasOpenArchive
              ? "Verify archive integrity and CRC checksums"
              : "Open an archive first to test integrity",
          )}
          disabled={!hasOpenArchive || busy}
          accentClass="text-[#22c55e]"
          icon={<Check className="size-[21px] stroke-[2.3]" />}
          onClick={onTest}
        />
        <ActionIconButton
          label={t("View")}
          description={t("Preview the selected entry")}
          shortcut="Space"
          disabled={busy || !canView}
          accentClass="text-[#a78bfa]"
          icon={<Eye className="size-[20px]" />}
          onClick={onView}
        />
        <ActionIconButton
          label={t("Delete")}
          description={t("Remove selected entries from a single unencrypted ZIP")}
          disabled={busy || !canDelete}
          accentClass="text-[#f87171]"
          icon={<Trash2 className="size-[19px]" />}
          onClick={onDelete}
        />
      </div>

      <div className="flex items-center gap-1.5">
        <div className="mx-1.5 h-5 w-px bg-[var(--rr-line-strong)]" aria-hidden="true" />
        <ActionIconButton
          label={t("Find")}
          description={t("Find / Filter Entries")}
          shortcut="Ctrl+F"
          accentClass="text-[#2dd4bf]"
          icon={<Search className="size-[20px]" />}
          onClick={onFind}
        />
        <ActionIconButton
          label={tr(language, "Info")}
          description={tr(
            language,
            hasOpenArchive
              ? "Inspect current archive details and compression ratio"
              : "View RustyRAR application information",
          )}
          accentClass="text-[#38bdf8]"
          icon={<Info className="size-[20px]" />}
          onClick={onInfo}
        />
        <ActionIconButton
          label={tr(language, "Settings")}
          description={tr(language, "Themes, Windows Explorer menu, Rar.exe, and updates")}
          shortcut="Ctrl+,"
          accentClass="text-[var(--rr-text-muted)]"
          badgeDot={hasUpdate}
          icon={<Settings className="size-[20px]" />}
          onClick={onSettings}
        />
      </div>
        </div>
      </ContextMenu.Trigger>

      <ContextMenu.Portal>
        <ContextMenu.Content className="z-50 min-w-[220px] rounded-[var(--rr-r-12)] border border-[var(--rr-line-strong)] bg-[var(--rr-overlay)] p-1 text-foreground shadow-[var(--rr-elev-menu)] outline-none">
          <BarCtxItem
            icon={<RefreshCw className="size-3.5" />}
            label={t("Hard Refresh")}
            shortcut="Alt+Shift+R"
            onSelect={onHardRefresh}
          />
          <BarCtxItem
            icon={<Contrast className="size-3.5" />}
            label={t("Switch Theme")}
            onSelect={onCycleTheme}
          />
          <BarCtxItem
            icon={<PanelLeft className="size-3.5" />}
            label={t(sidebarCollapsed ? "Show Sidebar" : "Hide Sidebar")}
            shortcut="Ctrl+B"
            onSelect={onToggleSidebar}
          />
          <ContextMenu.Separator className="my-1 h-px bg-[var(--rr-line)]" />
          <BarCtxItem
            icon={<Minus className="size-3.5" />}
            label={t("Minimize")}
            onSelect={() => void windowControls.minimize()}
          />
          <BarCtxItem
            icon={<Maximize2 className="size-3.5" />}
            label={t("Maximize")}
            onSelect={() => void windowControls.toggleMaximize()}
          />
          <ContextMenu.Separator className="my-1 h-px bg-[var(--rr-line)]" />
          <BarCtxItem
            icon={<Settings className="size-3.5" />}
            label={t("Settings…")}
            shortcut="Ctrl+,"
            onSelect={onSettings}
          />
          <BarCtxItem
            icon={<Info className="size-3.5" />}
            label={t("About RustyRAR")}
            onSelect={onOpenAbout}
          />
        </ContextMenu.Content>
      </ContextMenu.Portal>
    </ContextMenu.Root>
  );
}

function BarCtxItem({
  icon,
  label,
  shortcut,
  onSelect,
}: {
  icon: React.ReactNode;
  label: string;
  shortcut?: string;
  onSelect: () => void;
}) {
  return (
    <ContextMenu.Item
      onSelect={onSelect}
      className="flex h-[30px] cursor-pointer items-center justify-between gap-4 rounded-[var(--rr-r-8)] px-2.5 text-[13px] outline-none select-none data-[highlighted]:bg-[var(--rr-wash)]"
    >
      <span className="flex items-center gap-2.5">
        <span className="text-[var(--rr-text-muted)]">{icon}</span>
        <span>{label}</span>
      </span>
      {shortcut ? (
        <span className="font-mono text-[11px] text-[var(--rr-text-subtle)]">{shortcut}</span>
      ) : null}
    </ContextMenu.Item>
  );
}

function ActionIconButton({
  label,
  description,
  shortcut,
  disabled,
  accentClass,
  badgeDot,
  icon,
  onClick,
}: {
  label: string;
  description: string;
  shortcut?: string;
  disabled?: boolean;
  accentClass: string;
  badgeDot?: boolean;
  icon: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <SimpleTooltip content={label} description={description} shortcut={shortcut} delayDuration={180}>
      <span className="inline-flex">
        <button
          type="button"
          disabled={disabled}
          onClick={onClick}
          aria-label={label}
          className={cn(
            "relative inline-flex size-9 cursor-pointer items-center justify-center rounded-[var(--rr-r-8)] border border-transparent transition-all duration-[120ms]",
            "hover:border-[var(--rr-line-strong)] hover:bg-[var(--rr-surface)] active:scale-[0.95]",
            "disabled:pointer-events-none disabled:opacity-35",
            accentClass,
          )}
        >
          {icon}
          {badgeDot ? (
            <span
              className="absolute top-1.5 end-1.5 size-2 rounded-full bg-[var(--rr-signal)] ring-2 ring-[var(--rr-frame)]"
              aria-hidden="true"
            />
          ) : null}
        </button>
      </span>
    </SimpleTooltip>
  );
}
