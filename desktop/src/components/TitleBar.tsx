import React, { useEffect, useState } from "react";
import * as ContextMenu from "@radix-ui/react-context-menu";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  Contrast,
  Globe,
  Info,
  Maximize2,
  Minimize2,
  Minus,
  Moon,
  PanelLeft,
  RefreshCw,
  Search,
  Settings,
  Sun,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Keycap, SimpleTooltip } from "@/components/ui/primitives";
import { RustyRarMark } from "@/components/FileIcons";
import { AppMenu, type AppMenuProps } from "@/components/AppMenu";
import { isTauriRuntime, windowControls } from "@/lib/tauri";
import { APP_BUILD, LANGUAGES, tr, type LanguageCode } from "@/lib/i18n";
import type { ThemeMode } from "@/types/archive";

interface TitleBarProps {
  appVersion: string;
  language: LanguageCode;
  onLanguageChange: (lang: LanguageCode) => void;
  canBack: boolean;
  canForward: boolean;
  canUp: boolean;
  onBack: () => void;
  onForward: () => void;
  onUp: () => void;
  onGoHome: () => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  theme: ThemeMode;
  onCycleTheme: () => void;
  onHardRefresh: () => void;
  sidebarCollapsed: boolean;
  onToggleSidebar: () => void;
  onOpenSettings: () => void;
  onOpenAbout: () => void;
  menuProps: AppMenuProps;
}

export function TitleBar({
  appVersion,
  language,
  onLanguageChange,
  canBack,
  canForward,
  canUp,
  onBack,
  onForward,
  onUp,
  onGoHome,
  searchQuery,
  onSearchChange,
  searchInputRef,
  theme,
  onCycleTheme,
  onHardRefresh,
  sidebarCollapsed,
  onToggleSidebar,
  onOpenSettings,
  onOpenAbout,
  menuProps,
}: TitleBarProps) {
  const [isMaximized, setIsMaximized] = useState(false);

  useEffect(() => {
    if (!isTauriRuntime()) return;
    let active = true;
    const win = getCurrentWindow();
    const sync = () => {
      void win.isMaximized().then((m) => {
        if (active) setIsMaximized(m);
      }).catch(() => {});
    };
    sync();
    window.addEventListener("resize", sync);
    return () => {
      active = false;
      window.removeEventListener("resize", sync);
    };
  }, []);

  const themeLabel =
    theme === "light"
      ? tr(language, "Theme: Light")
      : theme === "dark"
        ? tr(language, "Theme: Dark")
        : tr(language, "Theme: Soft Gray");

  const t = (key: string) => tr(language, key);

  return (
    <ContextMenu.Root>
      <ContextMenu.Trigger asChild>
        <header
          data-tauri-drag-region
          onDoubleClick={(e) => {
            if ((e.target as HTMLElement).closest("button, input")) return;
            void windowControls.toggleMaximize();
          }}
          style={{
            background: "var(--rr-titlebar-bg)",
            borderBottom: "1px solid var(--rr-titlebar-border)",
            boxShadow: "var(--rr-titlebar-shadow)",
          }}
          className="relative z-20 flex h-12 shrink-0 items-center justify-between gap-3 px-2.5 select-none"
        >
      {/* Start: Frameless Prominent Brand Identity + Menu Button + Explorer Navigation */}
      <div className="flex items-center gap-2" data-tauri-drag-region>
        <SimpleTooltip
          content="RustyRAR"
          description={`v${appVersion} · ${tr(language, "Build")} ${APP_BUILD}`}
        >
          <button
            type="button"
            onClick={onGoHome}
            className="flex cursor-pointer items-center gap-2 rounded-[var(--rr-r-8)] px-2 py-1 transition-colors hover:bg-[var(--rr-wash)]"
            aria-label="RustyRAR Home"
          >
            <RustyRarMark size={26} />
            <span className="text-[14px] font-bold tracking-tight text-foreground">
              RustyRAR
            </span>
            <span className="hidden rounded-[var(--rr-r-4)] bg-[var(--rr-wash-strong)] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[var(--rr-text-muted)] md:inline">
              v{appVersion}
            </span>
          </button>
        </SimpleTooltip>

        <div className="h-4 w-px bg-[var(--rr-line-strong)]" aria-hidden="true" />

        <AppMenu {...menuProps} />

        <div className="h-4 w-px bg-[var(--rr-line)]" aria-hidden="true" />

        <div className="flex items-center gap-0.5">
          <SimpleTooltip content={tr(language, "Back")} shortcut="Alt+Left">
            <Button
              variant="ghost"
              size="icon"
              disabled={!canBack}
              onClick={onBack}
              aria-label={tr(language, "Back")}
            >
              <ArrowLeft className="rtl:rotate-180" />
            </Button>
          </SimpleTooltip>
          <SimpleTooltip content={tr(language, "Forward")} shortcut="Alt+Right">
            <Button
              variant="ghost"
              size="icon"
              disabled={!canForward}
              onClick={onForward}
              aria-label={tr(language, "Forward")}
            >
              <ArrowRight className="rtl:rotate-180" />
            </Button>
          </SimpleTooltip>
          <SimpleTooltip content={tr(language, "Up One Folder")} shortcut="Backspace">
            <Button
              variant="ghost"
              size="icon"
              disabled={!canUp}
              onClick={onUp}
              aria-label={tr(language, "Up")}
            >
              <ArrowUp />
            </Button>
          </SimpleTooltip>
        </div>
      </div>

      {/* Center: Quiet search box */}
      <div className="flex max-w-[460px] flex-1 items-center" data-tauri-drag-region>
        <div className="relative flex h-8 w-full items-center rounded-[var(--rr-r-8)] border border-[var(--rr-line)] bg-[var(--rr-wash)] transition-colors duration-[120ms] focus-within:border-[var(--rr-signal-line)] focus-within:bg-[var(--rr-surface)]">
          <Search
            className="pointer-events-none absolute start-2.5 size-3.5 shrink-0 text-[var(--rr-text-subtle)]"
            aria-hidden="true"
          />
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            onContextMenu={(e) => e.stopPropagation()}
            placeholder={tr(language, "Filter entries")}
            aria-label={tr(language, "Filter entries")}
            className="h-full w-full rounded-[var(--rr-r-8)] bg-transparent ps-8 pe-14 text-[13px] text-foreground placeholder:text-[var(--rr-text-subtle)]"
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={() => onSearchChange("")}
              aria-label={tr(language, "Clear Selection")}
              className="absolute end-1.5 inline-flex size-5 cursor-pointer items-center justify-center rounded-[var(--rr-r-4)] text-[var(--rr-text-subtle)] hover:bg-[var(--rr-wash-strong)] hover:text-foreground"
            >
              <X className="size-3.5" />
            </button>
          ) : (
            <Keycap className="pointer-events-none absolute end-2 hidden sm:inline-flex">
              Ctrl+F
            </Keycap>
          )}
        </div>
      </div>

      {/* End: Hard Refresh, Theme toggle, Language dropdown, Modern Window Controls */}
      <div className="flex items-center gap-0.5">
        <SimpleTooltip
          content={t("Hard Refresh")}
          description={t("Reload interface and refresh state")}
          shortcut="Alt+Shift+R"
        >
          <Button
            variant="ghost"
            size="icon"
            onClick={onHardRefresh}
            aria-label={t("Hard Refresh")}
          >
            <RefreshCw className="size-[15px]" />
          </Button>
        </SimpleTooltip>

        <SimpleTooltip content={themeLabel}>
          <Button
            variant="ghost"
            size="icon"
            onClick={onCycleTheme}
            aria-label={themeLabel}
          >
            {theme === "light" ? <Sun /> : theme === "dark" ? <Moon /> : <Contrast />}
          </Button>
        </SimpleTooltip>

        <DropdownMenu.Root>
          <SimpleTooltip content={tr(language, "Language")}>
            <DropdownMenu.Trigger asChild>
              <Button
                variant="ghost"
                size="icon"
                aria-label={tr(language, "Language")}
                className="data-[state=open]:bg-[var(--rr-wash-strong)]"
              >
                <Globe className="size-[16px]" />
              </Button>
            </DropdownMenu.Trigger>
          </SimpleTooltip>
          <DropdownMenu.Portal>
            <DropdownMenu.Content
              align="end"
              sideOffset={6}
              className="z-50 min-w-[180px] rounded-[var(--rr-r-12)] border border-[var(--rr-line-strong)] bg-[var(--rr-overlay)] p-1 text-foreground shadow-[var(--rr-elev-menu)] outline-none"
            >
              <DropdownMenu.Label className="px-2.5 py-1 text-[11px] font-medium text-[var(--rr-text-subtle)]">
                {tr(language, "Language")}
              </DropdownMenu.Label>
              {LANGUAGES.map((opt) => (
                <DropdownMenu.Item
                  key={opt.code}
                  onSelect={() => onLanguageChange(opt.code)}
                  className="flex h-[30px] cursor-pointer items-center justify-between gap-3 rounded-[var(--rr-r-8)] px-2.5 text-[13px] outline-none select-none data-[highlighted]:bg-[var(--rr-wash)]"
                >
                  <span>{opt.label}</span>
                  {language === opt.code ? (
                    <Check className="size-3.5 text-[var(--rr-signal)]" />
                  ) : null}
                </DropdownMenu.Item>
              ))}
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>

        <div className="ms-1.5 h-4 w-px bg-[var(--rr-line)]" aria-hidden="true" />

        <div className="ms-1 flex items-center gap-0.5" dir="ltr">
          <SimpleTooltip content={tr(language, "Minimize")} delayDuration={250}>
            <button
              type="button"
              aria-label={tr(language, "Minimize")}
              onClick={() => void windowControls.minimize()}
              className="inline-flex h-8 w-9 cursor-pointer items-center justify-center rounded-[var(--rr-r-8)] text-[var(--rr-text-muted)] transition-colors duration-[120ms] hover:bg-[var(--rr-wash-strong)] hover:text-foreground active:scale-[0.95]"
            >
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
                <line
                  x1="2"
                  y1="6.5"
                  x2="10"
                  y2="6.5"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                />
              </svg>
            </button>
          </SimpleTooltip>

          <SimpleTooltip
            content={tr(language, isMaximized ? "Restore" : "Maximize")}
            delayDuration={250}
          >
            <button
              type="button"
              aria-label={tr(language, isMaximized ? "Restore" : "Maximize")}
              onClick={() => {
                void windowControls.toggleMaximize();
                window.setTimeout(() => {
                  if (isTauriRuntime()) {
                    void getCurrentWindow().isMaximized().then(setIsMaximized).catch(() => {});
                  }
                }, 120);
              }}
              className="inline-flex h-8 w-9 cursor-pointer items-center justify-center rounded-[var(--rr-r-8)] text-[var(--rr-text-muted)] transition-colors duration-[120ms] hover:bg-[var(--rr-wash-strong)] hover:text-foreground active:scale-[0.95]"
            >
              {isMaximized ? (
                <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
                  <rect
                    x="1.75"
                    y="3.5"
                    width="6.75"
                    height="6.75"
                    rx="1.2"
                    stroke="currentColor"
                    strokeWidth="1.25"
                  />
                  <path
                    d="M3.75 3.5V2.6C3.75 1.99 4.24 1.5 4.85 1.5H9.15C9.76 1.5 10.25 1.99 10.25 2.6V6.9C10.25 7.51 9.76 8 9.15 8H8.5"
                    stroke="currentColor"
                    strokeWidth="1.25"
                    strokeLinecap="round"
                  />
                </svg>
              ) : (
                <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
                  <rect
                    x="1.75"
                    y="1.75"
                    width="8.5"
                    height="8.5"
                    rx="1.6"
                    stroke="currentColor"
                    strokeWidth="1.3"
                  />
                </svg>
              )}
            </button>
          </SimpleTooltip>

          <SimpleTooltip content={tr(language, "Close")} delayDuration={250}>
            <button
              type="button"
              aria-label={tr(language, "Close")}
              onClick={() => void windowControls.close()}
              className="inline-flex h-8 w-9 cursor-pointer items-center justify-center rounded-[var(--rr-r-8)] text-[var(--rr-text-muted)] transition-colors duration-[120ms] hover:bg-[var(--rr-close-hover-bg)] hover:text-[var(--rr-close-hover-fg)] active:scale-[0.95]"
            >
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
                <path
                  d="M2.4 2.4L9.6 9.6M9.6 2.4L2.4 9.6"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                />
              </svg>
            </button>
          </SimpleTooltip>
        </div>
      </div>
        </header>
      </ContextMenu.Trigger>

      <ContextMenu.Portal>
        <ContextMenu.Content className="z-50 min-w-[220px] rounded-[var(--rr-r-12)] border border-[var(--rr-line-strong)] bg-[var(--rr-overlay)] p-1 text-foreground shadow-[var(--rr-elev-menu)] outline-none">
          <TitleCtxItem
            icon={<RefreshCw className="size-3.5" />}
            label={t("Hard Refresh")}
            shortcut="Alt+Shift+R"
            onSelect={onHardRefresh}
          />
          <TitleCtxItem
            icon={theme === "light" ? <Sun className="size-3.5" /> : theme === "dark" ? <Moon className="size-3.5" /> : <Contrast className="size-3.5" />}
            label={t("Switch Theme")}
            onSelect={onCycleTheme}
          />
          <TitleCtxItem
            icon={<PanelLeft className="size-3.5" />}
            label={t(sidebarCollapsed ? "Show Sidebar" : "Hide Sidebar")}
            shortcut="Ctrl+B"
            onSelect={onToggleSidebar}
          />
          <ContextMenu.Separator className="my-1 h-px bg-[var(--rr-line)]" />
          <TitleCtxItem
            icon={<Minus className="size-3.5" />}
            label={t("Minimize")}
            onSelect={() => void windowControls.minimize()}
          />
          <TitleCtxItem
            icon={isMaximized ? <Minimize2 className="size-3.5" /> : <Maximize2 className="size-3.5" />}
            label={t(isMaximized ? "Restore" : "Maximize")}
            onSelect={() => void windowControls.toggleMaximize()}
          />
          <ContextMenu.Separator className="my-1 h-px bg-[var(--rr-line)]" />
          <TitleCtxItem
            icon={<Settings className="size-3.5" />}
            label={t("Settings…")}
            shortcut="Ctrl+,"
            onSelect={onOpenSettings}
          />
          <TitleCtxItem
            icon={<Info className="size-3.5" />}
            label={t("About RustyRAR")}
            onSelect={onOpenAbout}
          />
        </ContextMenu.Content>
      </ContextMenu.Portal>
    </ContextMenu.Root>
  );
}

function TitleCtxItem({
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
