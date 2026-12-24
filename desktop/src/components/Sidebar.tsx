import React from "react";
import {
  Archive,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Folder,
  Home,
  Lock,
  Monitor,
  Layers,
  Sparkles,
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
  entryFilter,
  onChangeFilter,
  hasOpenArchive,
}: SidebarProps) {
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
              <span className="px-2 text-[12px] font-semibold text-[var(--rr-text-muted)]">
                {tr(language, "Recent archives")}
              </span>
            ) : null}
            <div className="flex flex-col gap-0.5">
              {recentArchives.slice(0, 6).map((path) => (
                <SidebarItem
                  key={path}
                  collapsed={collapsed}
                  active={activeArchivePath === path}
                  icon={<Archive className="size-4 shrink-0 text-[var(--rr-signal)]" />}
                  label={basename(path)}
                  title={path}
                  onClick={() => onOpenArchive(path)}
                />
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </aside>
  );
}

function SidebarItem({
  collapsed,
  active,
  icon,
  label,
  title,
  onClick,
}: {
  collapsed: boolean;
  active: boolean;
  icon: React.ReactNode;
  label: string;
  title?: string;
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
