"use client";

import { Monitor, Moon, Sun, type LucideIcon } from "lucide-react";
import { useLayoutEffect, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  THEME_CHOICES,
  THEME_KEY,
  THEME_SCRIPT,
  type ThemeChoice,
  isDark,
  parseTheme,
} from "@/lib/theme";

const CHANGED = "flashcards:theme-changed";
const SYSTEM_DARK = "(prefers-color-scheme: dark)";

function stored(): ThemeChoice {
  try {
    return parseTheme(localStorage.getItem(THEME_KEY));
  } catch {
    return "system";
  }
}

function apply() {
  const dark = isDark(stored(), window.matchMedia(SYSTEM_DARK).matches);
  if (dark) document.documentElement.setAttribute("data-theme", "dark");
  else document.documentElement.removeAttribute("data-theme");
}

function subscribe(onChange: () => void) {
  const media = window.matchMedia(SYSTEM_DARK);
  // The system changing, or the choice made here or in another tab.
  const changed = () => {
    apply();
    onChange();
  };
  media.addEventListener("change", changed);
  window.addEventListener("storage", changed);
  window.addEventListener(CHANGED, changed);
  return () => {
    media.removeEventListener("change", changed);
    window.removeEventListener("storage", changed);
    window.removeEventListener(CHANGED, changed);
  };
}

/**
 * The script for <head>. It's only run by the browser parsing the server's
 * HTML; on the client it's inert, which keeps React from warning about it.
 */
export function ThemeScript() {
  return (
    <script
      type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }}
    />
  );
}

const OPTIONS: Record<ThemeChoice, { label: string; icon: LucideIcon }> = {
  system: { label: "System", icon: Monitor },
  light: { label: "Light", icon: Sun },
  dark: { label: "Dark", icon: Moon },
};

/** The theme switch. It also keeps the page's theme up to date. */
export function ThemeSwitch({ className }: { className?: string }) {
  const choice = useSyncExternalStore<ThemeChoice>(
    subscribe,
    stored,
    () => "system",
  );
  // Development's double mount can drop the attribute the script set.
  useLayoutEffect(apply, []);
  const Current = OPTIONS[choice].icon;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon"
            aria-label={`Theme: ${OPTIONS[choice].label}`}
            title="Theme"
            className={className}
          />
        }
      >
        <Current aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-36">
        {THEME_CHOICES.map((option) => {
          const { label, icon: Icon } = OPTIONS[option];
          return (
            <DropdownMenuItem
              key={option}
              aria-current={option === choice ? "true" : undefined}
              className="aria-current:font-semibold"
              onClick={() => {
                try {
                  localStorage.setItem(THEME_KEY, option);
                } catch {
                  // Storage blocked: the choice can't be kept.
                }
                window.dispatchEvent(new Event(CHANGED));
              }}
            >
              <Icon aria-hidden /> {label}
              {option === choice ? " ✓" : null}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
