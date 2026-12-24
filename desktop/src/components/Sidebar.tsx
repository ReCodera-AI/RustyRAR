import React from "react";
import * as ContextMenu from "@radix-ui/react-context-menu";
import {
  Archive,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  FileText,
  Folder,
  FolderOpen,
  Home,
  Lock,
  Monitor,
  Layers,
  PackagePlus,
  PanelLeft,
  RefreshCw,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { SimpleTooltip } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";
import { basename } from "@/lib/format";
import { tr, type LanguageCode } from "@/lib/i18n";
import type { QuickPlace } from "@/types/archive";

export type EntryFilterKind = "all" | "files" | "folders" | "encrypted";

interface SidebarProps {
  language: LanguageCode;
  collapsed: boolean;
  onToggleCollapse: () => void;
  quickPlaces: QuickPlace[];
  activeDiskPath: string | null;
  activeArchivePath: string | null;
  recentArchives: string[];
  onGoHome: () => void;
  onOpenDiskPlace: (path: string) => void;
  onOpenArchive: (path: string) => void;
  onRemoveRecentArchive: (path: string) => void;
  onClearRecentArchives: () => void;
  onShowInExplorer: (path: string) => void;
  onOpenArchiveDialog: () => void;
  onCreateArchiveDialog: () => void;
  onHardRefresh: () => void;
  entryFilter: EntryFilterKind;
  onChangeFilter: (filter: EntryFilterKind) => void;
  hasOpenArchive: boolean;
}

export function Sidebar({
  language,
  collapsed,
  onToggleCollapse,
  quickPlaces,
  activeDiskPath,
  activeArchivePath,
  recentArchives,
  onGoHome,
  onOpenDiskPlace,
  onOpenArchive,
  onRemoveRecentArchive,
  onClearRecentArchives,
  onShowInExplorer,
  onOpenArchiveDialog,
  onCreateArchiveDialog,
  onHardRefresh,
  entryFilter,
  onChangeFilter,
  hasOpenArchive,
}: SidebarProps) {
  const t = (key: string) => tr(language, key);
  const placeIcon = (id: string) => {
    switch (id) {
      case "home":
        return <Home className="size-4 shrink-0" />;
      case "desktop":
        return <Monitor className="size-4 shrink-0" />;
      case "downloads":
        return <Download className="size-4 shrink-0" />;
      default:
        return <FileText className="size-4 shrink-0" />;
    }
  };

  return (
    <ContextMenu.Root>
      <ContextMenu.Trigger asChild>
        <aside
          aria-label="Sidebar navigation"
          className={cn(
            "flex shrink-0 flex-col justify-between overflow-hidden px-1.5 pb-2",
            collapsed ? "w-[52px]" : "w-[248px]",
          )}
        >
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto pr-0.5">
        {/* Collapse toggle header */}
        <div className="flex items-center justify-between px-2 pt-1">
          {!collapsed ? (
            <span className="text-[12px] font-semibold text-[var(--rr-text-muted)]">
              {tr(language, "Places")}
            </span>
          ) : null}
          <SimpleTooltip
            content={tr(language, collapsed ? "Expand sidebar" : "Collapse sidebar")}
            side="right"
          >
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label={tr(language, collapsed ? "Expand sidebar" : "Collapse sidebar")}
              className="inline-flex size-6 cursor-pointer items-center justify-center rounded-[var(--rr-r-4)] text-[var(--rr-text-subtle)] transition-colors hover:bg-[var(--rr-wash)] hover:text-foreground"
            >
              {collapsed ? (
                <ChevronRight className="size-4 rtl:rotate-180" />
              ) : (
                <ChevronLeft className="size-4 rtl:rotate-180" />
              )}
            </button>
          </SimpleTooltip>
        </div>

        {/* Quick Places */}
        <nav className="flex flex-col gap-0.5" aria-label="Quick access">
          <SidebarItem
            collapsed={collapsed}
            active={!activeArchivePath && !activeDiskPath}
            icon={<Sparkles className="size-4 shrink-0" />}
            label={tr(language, "Welcome")}
            onClick={onGoHome}
          />
          {quickPlaces.map((place) => {
            const active = !activeArchivePath && activeDiskPath === place.path;
            return (
              <SidebarItem
                key={place.id}
                collapsed={collapsed}
                active={active}
                icon={placeIcon(place.id)}
                label={tr(language, place.label)}
                onClick={() => onOpenDiskPlace(place.path)}
              />
            );
          })}
        </nav>

        {/* Archive entry filters */}
        {hasOpenArchive ? (
          <div className="flex flex-col gap-1">
            {!collapsed ? (
              <>
                <div className="mx-2 my-1 h-px bg-[var(--rr-line)]" />
                <span className="px-2 text-[12px] font-semibold text-[var(--rr-text-muted)]">
                  {tr(language, "Archive scope")}
                </span>
              </>
            ) : (
              <div className="mx-2 my-1 h-px bg-[var(--rr-line)]" />
            )}
            <div className="flex flex-col gap-0.5">
              <SidebarItem
                collapsed={collapsed}
                active={entryFilter === "all"}
                icon={<Layers className="size-4 shrink-0" />}
                label={tr(language, "All entries")}
                onClick={() => onChangeFilter("all")}
              />
              <SidebarItem
                collapsed={collapsed}
                active={entryFilter === "folders"}
                icon={<Folder className="size-4 shrink-0" />}
                label={tr(language, "Folders only")}
                onClick={() => onChangeFilter("folders")}
              />
              <SidebarItem
                collapsed={collapsed}
                active={entryFilter === "files"}
                icon={<FileText className="size-4 shrink-0" />}
                label={tr(language, "Files only")}
                onClick={() => onChangeFilter("files")}
              />
              <SidebarItem
                collapsed={collapsed}
                active={entryFilter === "encrypted"}
                icon={<Lock className="size-4 shrink-0" />}
                label={tr(language, "Encrypted")}
                onClick={() => onChangeFilter("encrypted")}
              />
            </div>
          </div>
        ) : null}

        {/* Recent Archives */}
        {recentArchives.length > 0 ? (
          <div className="flex flex-col gap-1">
            <div className="mx-2 my-1 h-px bg-[var(--rr-line)]" />
            {!collapsed ? (
              <div className="flex items-center justify-between px-2">
                <span className="text-[12px] font-semibold text-[var(--rr-text-muted)]">
                  {t("Recent archives")}
                </span>
                <button
                  type="button"
                  onClick={onClearRecentArchives}
                  className="cursor-pointer rounded-[var(--rr-r-4)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--rr-text-subtle)] transition-colors hover:bg-[var(--rr-wash)] hover:text-foreground"
                >
                  {t("Clear")}
                </button>
              </div>
            ) : null}
            <div className="flex flex-col gap-0.5">
              {recentArchives.slice(0, 6).map((path) => (
                <ContextMenu.Root key={path}>
                  <ContextMenu.Trigger asChild>
                    <div
                      onContextMenu={(e) => e.stopPropagation()}
                      className="group relative flex items-center"
                    >
                      <SidebarItem
                        collapsed={collapsed}
                        active={activeArchivePath === path}
                        icon={<Archive className="size-4 shrink-0 text-[var(--rr-signal)]" />}
                        label={basename(path)}
                        title={path}
                        className={!collapsed ? "pe-7" : undefined}
                        onClick={() => onOpenArchive(path)}
                      />
                      {!collapsed ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onRemoveRecentArchive(path);
                          }}
                          aria-label={t("Remove from Recent")}
                          title={t("Remove from Recent")}
                          className="absolute end-1 inline-flex size-5 cursor-pointer items-center justify-center rounded-[var(--rr-r-4)] text-[var(--rr-text-subtle)] opacity-0 transition-all group-hover:opacity-100 hover:bg-[var(--rr-wash-strong)] hover:text-foreground"
                        >
                          <X className="size-3" />
                        </button>
                      ) : null}
                    </div>
                  </ContextMenu.Trigger>
                  <ContextMenu.Portal>
                    <ContextMenu.Content className="z-50 min-w-[220px] rounded-[var(--rr-r-12)] border border-[var(--rr-line-strong)] bg-[var(--rr-overlay)] p-1 text-foreground shadow-[var(--rr-elev-menu)] outline-none">
                      <SidebarCtxItem
                        icon={<FolderOpen className="size-3.5" />}
                        label={t("Open Archive")}
                        onSelect={() => onOpenArchive(path)}
                      />
                      <SidebarCtxItem
                        icon={<Folder className="size-3.5" />}
                        label={t("Show in Explorer")}
                        onSelect={() => onShowInExplorer(path)}
                      />
                      <SidebarCtxItem
                        icon={<Copy className="size-3.5" />}
                        label={t("Copy Path")}
                        onSelect={() => void navigator.clipboard?.writeText(path)}
                      />
                      <ContextMenu.Separator className="my-1 h-px bg-[var(--rr-line)]" />
                      <SidebarCtxItem
                        icon={<X className="size-3.5" />}
                        label={t("Remove from Recent")}
                        onSelect={() => onRemoveRecentArchive(path)}
                      />
                      <SidebarCtxItem
                        icon={<Trash2 className="size-3.5" />}
                        label={t("Clear All Recent Archives")}
                        onSelect={onClearRecentArchives}
                      />
                    </ContextMenu.Content>
                  </ContextMenu.Portal>
                </ContextMenu.Root>
              ))}
            </div>
          </div>
        ) : null}
      </div>
        </aside>
      </ContextMenu.Trigger>

      <ContextMenu.Portal>
        <ContextMenu.Content className="z-50 min-w-[220px] rounded-[var(--rr-r-12)] border border-[var(--rr-line-strong)] bg-[var(--rr-overlay)] p-1 text-foreground shadow-[var(--rr-elev-menu)] outline-none">
          <SidebarCtxItem
            icon={<Home className="size-3.5" />}
            label={t("Welcome Home")}
            onSelect={onGoHome}
          />
          <SidebarCtxItem
            icon={<FolderOpen className="size-3.5" />}
            label={t("Open Archive…")}
            shortcut="Ctrl+O"
            onSelect={onOpenArchiveDialog}
          />
          <SidebarCtxItem
            icon={<PackagePlus className="size-3.5" />}
            label={t("Create Archive…")}
            shortcut="Ctrl+N"
            onSelect={onCreateArchiveDialog}
          />
          <ContextMenu.Separator className="my-1 h-px bg-[var(--rr-line)]" />
          <SidebarCtxItem
            icon={<PanelLeft className="size-3.5" />}
            label={t(collapsed ? "Expand Sidebar" : "Collapse Sidebar")}
            shortcut="Ctrl+B"
            onSelect={onToggleCollapse}
          />
          <SidebarCtxItem
            icon={<Trash2 className="size-3.5" />}
            label={t("Clear Recent Archives")}
            disabled={recentArchives.length === 0}
            onSelect={onClearRecentArchives}
          />
          <SidebarCtxItem
            icon={<RefreshCw className="size-3.5" />}
            label={t("Hard Refresh")}
            shortcut="Alt+Shift+R"
            onSelect={onHardRefresh}
          />
        </ContextMenu.Content>
      </ContextMenu.Portal>
    </ContextMenu.Root>
  );
}

function SidebarCtxItem({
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
    <ContextMenu.Item
      disabled={disabled}
      onSelect={onSelect}
      className="flex h-[30px] cursor-pointer items-center justify-between gap-4 rounded-[var(--rr-r-8)] px-2.5 text-[13px] outline-none select-none data-[disabled]:pointer-events-none data-[disabled]:opacity-40 data-[highlighted]:bg-[var(--rr-wash)]"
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

function SidebarItem({
  collapsed,
  active,
  icon,
  label,
  title,
  className,
  onClick,
}: {
  collapsed: boolean;
  active: boolean;
  icon: React.ReactNode;
  label: string;
  title?: string;
  className?: string;
  onClick: () => void;
}) {
  const button = (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex h-8 w-full cursor-pointer items-center gap-2.5 rounded-[var(--rr-r-8)] px-2.5 text-start text-[13px] transition-colors duration-[120ms]",
        active
          ? "bg-[var(--rr-selected)] font-semibold text-foreground"
          : "text-[var(--rr-text-muted)] hover:bg-[var(--rr-wash)] hover:text-foreground",
        collapsed && "justify-center px-0",
        className,
      )}
    >
      <span className={cn(active ? "text-[var(--rr-signal)]" : "text-[var(--rr-text-subtle)]")}>
        {icon}
      </span>
      {!collapsed ? <span className="truncate">{label}</span> : null}
    </button>
  );

  if (collapsed) {
    return (
      <SimpleTooltip content={label} side="right">
        {button}
      </SimpleTooltip>
    );
  }
  return button;
}
