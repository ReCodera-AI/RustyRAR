import React from "react";
import {
  Check,
  FolderOpen,
  FolderOutput,
  Info,
  Plus,
  Search,
  Settings,
  Zap,
} from "lucide-react";
import { SimpleTooltip } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

interface QuickActionBarProps {
  hasOpenArchive: boolean;
  busy: boolean;
  hasUpdate: boolean;
  onAdd: () => void;
  onOpen: () => void;
  onExtractTo: () => void;
  onSmartExtract: () => void;
  onTest: () => void;
  onFind: () => void;
  onInfo: () => void;
  onSettings: () => void;
}

export function QuickActionBar({
  hasOpenArchive,
  busy,
  hasUpdate,
  onAdd,
  onOpen,
  onExtractTo,
  onSmartExtract,
  onTest,
  onFind,
  onInfo,
  onSettings,
}: QuickActionBarProps) {
  return (
    <div
      role="toolbar"
      aria-label="Quick actions"
      className="flex h-10 shrink-0 items-center justify-end gap-1 border-b border-[var(--rr-line)] bg-[var(--rr-frame)] px-3 select-none"
    >
      {/* Group 1: Add & Open */}
      <ActionIconButton
        label="Add"
        description="Create a new compressed archive"
        shortcut="Ctrl+N"
        disabled={busy}
        accentClass="text-[#fb923c]"
        icon={<Plus className="size-[17px] stroke-[2.2]" />}
        onClick={onAdd}
      />
      <ActionIconButton
        label="Open"
        description="Open an existing archive file"
        shortcut="Ctrl+O"
        disabled={busy}
        accentClass="text-[#eab308]"
        icon={<FolderOpen className="size-[17px]" />}
        onClick={onOpen}
      />

      <div className="mx-1 h-4 w-px bg-[var(--rr-line-strong)]" aria-hidden="true" />

      {/* Group 2: Extract To, Smart Extract & Test */}
      <ActionIconButton
        label="Extract To"
        description={
          hasOpenArchive
            ? "Choose destination folder and extraction options"
            : "Open an archive first to extract"
        }
        disabled={!hasOpenArchive || busy}
        accentClass="text-[#60a5fa]"
        icon={<FolderOutput className="size-[17px]" />}
        onClick={onExtractTo}
      />
      <ActionIconButton
        label="Smart Extract"
        description={
          hasOpenArchive
            ? "Extract here for a single root item, or into a subfolder"
            : "Open an archive first to run Smart Extract"
        }
        disabled={!hasOpenArchive || busy}
        accentClass="text-[#34d399]"
        icon={<Zap className="size-[17px]" />}
        onClick={onSmartExtract}
      />
      <ActionIconButton
        label="Test"
        description={
          hasOpenArchive
            ? "Verify archive integrity and CRC checksums"
            : "Open an archive first to test integrity"
        }
        disabled={!hasOpenArchive || busy}
        accentClass="text-[#22c55e]"
        icon={<Check className="size-[17px] stroke-[2.3]" />}
        onClick={onTest}
      />

      <div className="mx-1 h-4 w-px bg-[var(--rr-line-strong)]" aria-hidden="true" />

      {/* Group 3: Find, Info & Settings */}
      <ActionIconButton
        label="Find"
        description="Focus the entry filter bar"
        shortcut="Ctrl+F"
        accentClass="text-[#93c5fd]"
        icon={<Search className="size-[16px]" />}
        onClick={onFind}
      />
      <ActionIconButton
        label="Info"
        description={
          hasOpenArchive
            ? "Inspect current archive details and compression ratio"
            : "View RustyRAR application information"
        }
        accentClass="text-[#38bdf8]"
        icon={<Info className="size-[17px]" />}
        onClick={onInfo}
      />
      <ActionIconButton
        label="Settings"
        description="Themes, Windows Explorer menu, Rar.exe, and updates"
        shortcut="Ctrl+,"
        accentClass="text-[var(--rr-text-muted)]"
        badgeDot={hasUpdate}
        icon={<Settings className="size-[16px]" />}
        onClick={onSettings}
      />
    </div>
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
            "relative inline-flex size-8 cursor-pointer items-center justify-center rounded-[var(--rr-r-8)] border border-transparent transition-all duration-[120ms]",
            "hover:border-[var(--rr-line-strong)] hover:bg-[var(--rr-surface)] active:scale-[0.96]",
            "disabled:pointer-events-none disabled:opacity-35",
            accentClass,
          )}
        >
          {icon}
          {badgeDot ? (
            <span
              className="absolute top-1 right-1 size-2 rounded-full bg-[var(--rr-signal)] ring-2 ring-[var(--rr-frame)]"
              aria-hidden="true"
            />
          ) : null}
        </button>
      </span>
    </SimpleTooltip>
  );
}
