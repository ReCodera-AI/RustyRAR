import React from "react";
import * as ContextMenu from "@radix-ui/react-context-menu";
import {
  Archive,
  ArrowRight,
  Copy,
  Cpu,
  Folder,
  FolderOpen,
  HardDrive,
  Keyboard,
  Lock,
  PackagePlus,
  RefreshCw,
  Settings,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { RustyRarMark } from "@/components/FileIcons";
import { Badge, Keycap } from "@/components/ui/primitives";
import { basename, dirname } from "@/lib/format";
import { tr, type LanguageCode } from "@/lib/i18n";
import type { QuickPlace } from "@/types/archive";

interface WelcomeViewProps {
  language: LanguageCode;
  appVersion: string;
  recentArchives: string[];
  quickPlaces: QuickPlace[];
  dropHover: boolean;
  onOpenArchiveDialog: () => void;
  onOpenCreateDialog: () => void;
  onOpenRecentArchive: (path: string) => void;
  onRemoveRecentArchive: (path: string) => void;
  onClearRecentArchives: () => void;
  onShowInExplorer: (path: string) => void;
  onOpenDiskPlace: (path: string) => void;
  onHardRefresh: () => void;
  onOpenShortcuts: () => void;
  onOpenSettings: () => void;
}

export function WelcomeView({
  language,
  appVersion,
  recentArchives,
  quickPlaces,
  dropHover,
  onOpenArchiveDialog,
  onOpenCreateDialog,
  onOpenRecentArchive,
  onRemoveRecentArchive,
  onClearRecentArchives,
  onShowInExplorer,
  onOpenDiskPlace,
  onHardRefresh,
  onOpenShortcuts,
  onOpenSettings,
}: WelcomeViewProps) {
  const defaultPlace = quickPlaces.find((p) => p.id === "downloads") ?? quickPlaces[0];
  const t = (key: string) => tr(language, key);

  return (
    <ContextMenu.Root>
      <ContextMenu.Trigger asChild>
        <div className="relative flex min-h-0 flex-1 flex-col overflow-y-auto px-6 py-8">
      <div className="mx-auto flex w-full max-w-[780px] flex-1 flex-col justify-center gap-7">
        {/* Professional Brand Hero — Larger Frameless Icon */}
        <div className="flex flex-col items-center gap-3.5 text-center">
          <div className="flex items-center justify-center drop-shadow-[0_14px_28px_rgba(194,65,12,0.28)]">
            <RustyRarMark size={108} />
          </div>
          <div className="flex flex-col items-center gap-1.5">
            <div className="flex items-center gap-2">
              <h1 className="text-[26px] font-bold tracking-tight text-foreground">
                RustyRAR
              </h1>
              <Badge variant="default">v{appVersion}</Badge>
            </div>
            <p className="max-w-[500px] text-[13px] leading-relaxed text-[var(--rr-text-muted)]">
              {tr(
                language,
                "Fast, memory-safe, multi-threaded archive manager for Windows — built in Rust with AES-256 encryption, Smart Extract, and Quick Look previews.",
              )}
            </p>
          </div>
        </div>

        {/* Primary Action Cards */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <ActionCard
            icon={<FolderOpen className="size-5 text-[var(--rr-signal)]" />}
            title={tr(language, "Open Archive")}
            description={tr(language, "Inspect ZIP, RAR, 7Z, TAR, GZ, or ZST archives")}
            shortcut="Ctrl+O"
            onClick={onOpenArchiveDialog}
          />
          <ActionCard
            icon={<PackagePlus className="size-5 text-[var(--rr-signal)]" />}
            title={tr(language, "Create Archive")}
            description={tr(language, "Compress files & folders with AES-256 protection")}
            shortcut="Ctrl+N"
            onClick={onOpenCreateDialog}
          />
          <ActionCard
            icon={<HardDrive className="size-5 text-[var(--rr-signal)]" />}
            title={
              defaultPlace
                ? `${tr(language, "Browse")} ${tr(language, defaultPlace.label)}`
                : tr(language, "Browse Disk")
            }
            description={tr(language, "Explore local folders filtered to archives")}
            onClick={() => defaultPlace && onOpenDiskPlace(defaultPlace.path)}
            disabled={!defaultPlace}
          />
        </div>

        {/* Recent Archives or Drop Hint */}
        {recentArchives.length > 0 ? (
          <div className="flex flex-col gap-2 rounded-[var(--rr-r-12)] border border-[var(--rr-line)] bg-[var(--rr-surface)] p-3.5">
            <div className="flex items-center justify-between px-1">
              <span className="text-[12px] font-semibold text-[var(--rr-text-muted)]">
                {t("Recent Archives")}
              </span>
              <div className="flex items-center gap-2.5">
                <span className="text-[11px] text-[var(--rr-text-subtle)]">
                  {t("Click to open directly")}
                </span>
                <button
                  type="button"
                  onClick={onClearRecentArchives}
                  className="cursor-pointer rounded-[var(--rr-r-4)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--rr-text-subtle)] transition-colors hover:bg-[var(--rr-wash)] hover:text-foreground"
                >
                  {t("Clear")}
                </button>
              </div>
            </div>
            <div className="flex flex-col gap-0.5">
              {recentArchives.slice(0, 5).map((path) => (
                <ContextMenu.Root key={path}>
                  <ContextMenu.Trigger asChild>
                    <div
                      onContextMenu={(e) => e.stopPropagation()}
                      className="group relative flex items-center"
                    >
                      <button
                        type="button"
                        onClick={() => onOpenRecentArchive(path)}
                        className="flex h-9 w-full cursor-pointer items-center justify-between gap-3 rounded-[var(--rr-r-8)] px-2.5 pe-9 text-start transition-colors hover:bg-[var(--rr-wash)]"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <Archive className="size-4 shrink-0 text-[var(--rr-signal)]" />
                          <span className="truncate text-[13px] font-medium text-foreground">
                            {basename(path)}
                          </span>
                          <span className="hidden truncate font-mono text-[11px] text-[var(--rr-text-subtle)] sm:inline">
                            {dirname(path)}
                          </span>
                        </div>
                        <ArrowRight className="size-3.5 shrink-0 text-[var(--rr-text-subtle)] opacity-0 transition-opacity group-hover:opacity-100 rtl:rotate-180" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onRemoveRecentArchive(path);
                        }}
                        aria-label={t("Remove from Recent")}
                        title={t("Remove from Recent")}
                        className="absolute end-1.5 inline-flex size-6 cursor-pointer items-center justify-center rounded-[var(--rr-r-4)] text-[var(--rr-text-subtle)] opacity-0 transition-all group-hover:opacity-100 hover:bg-[var(--rr-wash-strong)] hover:text-foreground"
                      >
                        <X className="size-3.5" />
                      </button>
                    </div>
                  </ContextMenu.Trigger>
                  <ContextMenu.Portal>
                    <ContextMenu.Content className="z-50 min-w-[220px] rounded-[var(--rr-r-12)] border border-[var(--rr-line-strong)] bg-[var(--rr-overlay)] p-1 text-foreground shadow-[var(--rr-elev-menu)] outline-none">
                      <WelcomeCtxItem
                        icon={<FolderOpen className="size-3.5" />}
                        label={t("Open Archive")}
                        onSelect={() => onOpenRecentArchive(path)}
                      />
                      <WelcomeCtxItem
                        icon={<Folder className="size-3.5" />}
                        label={t("Show in Explorer")}
                        onSelect={() => onShowInExplorer(path)}
                      />
                      <WelcomeCtxItem
                        icon={<Copy className="size-3.5" />}
                        label={t("Copy Path")}
                        onSelect={() => void navigator.clipboard?.writeText(path)}
                      />
                      <ContextMenu.Separator className="my-1 h-px bg-[var(--rr-line)]" />
                      <WelcomeCtxItem
                        icon={<X className="size-3.5" />}
                        label={t("Remove from Recent")}
                        onSelect={() => onRemoveRecentArchive(path)}
                      />
                      <WelcomeCtxItem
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
        ) : (
          <div className="flex items-center justify-center rounded-[var(--rr-r-12)] border border-dashed border-[var(--rr-line-strong)] bg-[var(--rr-wash)] px-4 py-5 text-center text-[13px] text-[var(--rr-text-muted)]">
            {tr(
              language,
              "Drag and drop any archive here to open it, or drop files and folders to compress them.",
            )}
          </div>
        )}

        {/* Capability Strip */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <CapabilityChip icon={<Cpu className="size-3.5" />} label={tr(language, "Multi-Threaded Rust")} />
          <CapabilityChip icon={<Sparkles className="size-3.5" />} label={tr(language, "Smart Extract")} />
          <CapabilityChip icon={<Lock className="size-3.5" />} label={tr(language, "AES-256 Encryption")} />
          <CapabilityChip icon={<ShieldCheck className="size-3.5" />} label={tr(language, "Zip-Slip Protected")} />
        </div>
      </div>

      {dropHover ? (
        <div className="pointer-events-none absolute inset-3 flex items-center justify-center rounded-[var(--rr-r-12)] border-2 border-dashed border-[var(--rr-signal)] bg-[var(--rr-signal-wash)]">
          <div className="rounded-[var(--rr-r-8)] bg-[var(--rr-overlay)] px-4 py-2 text-[13px] font-semibold text-foreground shadow-[var(--rr-elev-menu)]">
            {t("Drop to open archive or compress files")}
          </div>
        </div>
      ) : null}
        </div>
      </ContextMenu.Trigger>

      <ContextMenu.Portal>
        <ContextMenu.Content className="z-50 min-w-[228px] rounded-[var(--rr-r-12)] border border-[var(--rr-line-strong)] bg-[var(--rr-overlay)] p-1 text-foreground shadow-[var(--rr-elev-menu)] outline-none">
          <WelcomeCtxItem
            icon={<FolderOpen className="size-3.5" />}
            label={t("Open Archive…")}
            shortcut="Ctrl+O"
            onSelect={onOpenArchiveDialog}
          />
          <WelcomeCtxItem
            icon={<PackagePlus className="size-3.5" />}
            label={t("Create Archive…")}
            shortcut="Ctrl+N"
            onSelect={onOpenCreateDialog}
          />
          <ContextMenu.Separator className="my-1 h-px bg-[var(--rr-line)]" />
          {defaultPlace ? (
            <WelcomeCtxItem
              icon={<HardDrive className="size-3.5" />}
              label={`${t("Browse")} ${t(defaultPlace.label)}`}
              onSelect={() => onOpenDiskPlace(defaultPlace.path)}
            />
          ) : null}
          <WelcomeCtxItem
            icon={<Trash2 className="size-3.5" />}
            label={t("Clear Recent Archives")}
            disabled={recentArchives.length === 0}
            onSelect={onClearRecentArchives}
          />
          <ContextMenu.Separator className="my-1 h-px bg-[var(--rr-line)]" />
          <WelcomeCtxItem
            icon={<RefreshCw className="size-3.5" />}
            label={t("Hard Refresh")}
            shortcut="Alt+Shift+R"
            onSelect={onHardRefresh}
          />
          <WelcomeCtxItem
            icon={<Keyboard className="size-3.5" />}
            label={t("Keyboard Shortcuts")}
            onSelect={onOpenShortcuts}
          />
          <WelcomeCtxItem
            icon={<Settings className="size-3.5" />}
            label={t("Settings…")}
            shortcut="Ctrl+,"
            onSelect={onOpenSettings}
          />
        </ContextMenu.Content>
      </ContextMenu.Portal>
    </ContextMenu.Root>
  );
}

function WelcomeCtxItem({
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

function ActionCard({
  icon,
  title,
  description,
  shortcut,
  disabled,
  onClick,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  shortcut?: string;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="group flex cursor-pointer flex-col gap-2 rounded-[var(--rr-r-12)] border border-[var(--rr-line)] bg-[var(--rr-surface)] p-4 text-start transition-all duration-[120ms] hover:border-[var(--rr-signal-line)] hover:bg-[var(--rr-wash)] disabled:pointer-events-none disabled:opacity-45"
    >
      <div className="flex w-full items-center justify-between gap-2">
        <div className="flex size-9 items-center justify-center rounded-[var(--rr-r-8)] bg-[var(--rr-signal-wash)]">
          {icon}
        </div>
        {shortcut ? <Keycap>{shortcut}</Keycap> : null}
      </div>
      <div className="flex flex-col gap-0.5">
        <span className="text-[13px] font-semibold text-foreground">{title}</span>
        <span className="text-[12px] leading-snug text-[var(--rr-text-muted)]">{description}</span>
      </div>
    </button>
  );
}

function CapabilityChip({ icon, label }: { icon: React.ReactNode; label: string }) {
  return (
    <div className="flex items-center justify-center gap-1.5 rounded-[var(--rr-r-8)] border border-[var(--rr-line)] bg-[var(--rr-wash)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--rr-text-muted)]">
      <span className="text-[var(--rr-signal)]">{icon}</span>
      <span className="truncate">{label}</span>
    </div>
  );
}
