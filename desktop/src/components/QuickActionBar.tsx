import React from "react";
import {
  Check,
  FolderOpen,
  FolderOutput,
  Info,
  Plus,
  Settings,
  Zap,
} from "lucide-react";
import { SimpleTooltip } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";
import { tr, type LanguageCode } from "@/lib/i18n";

interface QuickActionBarProps {
  language: LanguageCode;
  hasOpenArchive: boolean;
  busy: boolean;
  hasUpdate: boolean;
  onAdd: () => void;
  onOpen: () => void;
  onExtractTo: () => void;
  onSmartExtract: () => void;
  onTest: () => void;
  onInfo: () => void;
  onSettings: () => void;
}

export function QuickActionBar({
  language,
  hasOpenArchive,
  busy,
  hasUpdate,
  onAdd,
  onOpen,
  onExtractTo,
  onSmartExtract,
  onTest,
  onInfo,
  onSettings,
}: QuickActionBarProps) {
  return (
    <div
      role="toolbar"
      aria-label="Quick actions"
      className="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-[var(--rr-line)] bg-[var(--rr-frame)] px-3.5 select-none"
    >
      {/* Left/Start Group: Add, Open | Extract To, Smart Extract, Test */}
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
      </div>

      {/* Right/End Group: Info & Settings */}
      <div className="flex items-center gap-1.5">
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
