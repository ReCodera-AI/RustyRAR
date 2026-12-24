import React from "react";
import {
  Archive,
  ArrowRight,
  Cpu,
  FolderOpen,
  HardDrive,
  Lock,
  PackagePlus,
  ShieldCheck,
  Sparkles,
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
  onOpenDiskPlace: (path: string) => void;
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
  onOpenDiskPlace,
}: WelcomeViewProps) {
  const defaultPlace = quickPlaces.find((p) => p.id === "downloads") ?? quickPlaces[0];

  return (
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
                {tr(language, "Recent Archives")}
              </span>
              <span className="text-[11px] text-[var(--rr-text-subtle)]">
                {tr(language, "Click to open directly")}
              </span>
            </div>
            <div className="flex flex-col gap-0.5">
              {recentArchives.slice(0, 5).map((path) => (
                <button
                  key={path}
                  type="button"
                  onClick={() => onOpenRecentArchive(path)}
                  className="group flex h-9 w-full cursor-pointer items-center justify-between gap-3 rounded-[var(--rr-r-8)] px-2.5 text-start transition-colors hover:bg-[var(--rr-wash)]"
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
            {tr(language, "Drop to open archive or compress files")}
          </div>
        </div>
      ) : null}
    </div>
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
