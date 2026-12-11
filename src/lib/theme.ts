/**
 * The colour theme: the system's by default, or the one picked with the
 * switch, remembered in this browser. It's applied as data-theme="dark" on
 * <html> (see globals.css), which JSX doesn't manage, so React leaves it be.
 */
export const THEME_CHOICES = ["system", "light", "dark"] as const;
export type ThemeChoice = (typeof THEME_CHOICES)[number];

export const THEME_KEY = "flashcards:theme";

export function parseTheme(stored: string | null): ThemeChoice {
  return THEME_CHOICES.find((choice) => choice === stored) ?? "system";
}

export function isDark(choice: ThemeChoice, systemDark: boolean) {
  return choice === "system" ? systemDark : choice === "dark";
}

/**
 * Runs in <head> before the first paint, so a dark page never flashes light.
 * It's the same rule as isDark above, written to stand alone.
 */
export const THEME_SCRIPT = `(function(){try{var t=null;try{t=localStorage.getItem("${THEME_KEY}")}catch(e){}var d=t==="dark"||(t!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches);if(d)document.documentElement.setAttribute("data-theme","dark")}catch(e){}})()`;
