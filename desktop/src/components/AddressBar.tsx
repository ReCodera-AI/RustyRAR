import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ArrowUp, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SimpleTooltip } from "@/components/ui/primitives";
import { tr, type LanguageCode } from "@/lib/i18n";

interface AddressBarProps {
  canBack: boolean;
  canForward: boolean;
  canUp: boolean;
  onBack: () => void;
  onForward: () => void;
  onUp: () => void;
  language: LanguageCode;
  path: string;
  recent: string[];
  onNavigate: (path: string) => void;
  onFind: () => void;
}

export function AddressBar({
  canBack,
  canForward,
  canUp,
  onBack,
  onForward,
  onUp,
  language, path, recent, onNavigate, onFind,
}: AddressBarProps) {
  const [draft, setDraft] = useState(path);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => setDraft(path), [path]);
  useEffect(() => {
    const focus = (event: KeyboardEvent) => {
      if ((event.ctrlKey && event.key.toLowerCase() === "l") ||
          (event.altKey && event.key.toLowerCase() === "d")) {
        event.preventDefault();
        input.current?.select();
      }
    };
    window.addEventListener("keydown", focus);
    return () => window.removeEventListener("keydown", focus);
  }, []);

  return (
    <div className="flex h-11 shrink-0 items-center gap-2 border-b border-[var(--rr-line)] bg-[var(--rr-frame)] px-3.5">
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
      <div className="flex h-8 min-w-0 flex-1 items-center rounded-[var(--rr-r-8)] border border-[var(--rr-line)] bg-[var(--rr-wash)] focus-within:border-[var(--rr-signal-line)]">
        <input
          ref={input}
          list="recent-locations"
          dir="ltr"
          aria-label={tr(language, "Address")}
          placeholder={tr(language, "Enter a folder or archive path")}
          className="min-w-0 flex-1 bg-transparent px-3 text-[13px] text-foreground outline-none"
          value={draft}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setDraft(path);
              e.currentTarget.blur();
            } else if (e.key === "Enter" && draft.trim()) {
              onNavigate(draft.trim());
              e.currentTarget.blur();
            }
          }}
        />
        <datalist id="recent-locations">
          {recent.map((location) => <option key={location} value={location} />)}
        </datalist>
        <Button variant="ghost" size="icon" aria-label={tr(language, "Open")}
          disabled={!draft.trim()} onClick={() => onNavigate(draft.trim())}>
          <ArrowRight className="size-4 rtl:rotate-180" />
        </Button>
      </div>
      <Button variant="ghost" size="icon" aria-label={tr(language, "Find")} onClick={onFind}>
        <Search className="size-4" />
      </Button>
    </div>
  );
}
