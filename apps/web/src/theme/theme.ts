// Theme choice: "system" follows the OS; "light"/"dark" force a theme.
// The CSS side lives in index.css; the before-first-paint side in index.html.

export type ThemeChoice = "system" | "light" | "dark";

// Must match the key read by the inline script in index.html.
const STORAGE_KEY = "theme";

export function readThemeChoice(): ThemeChoice {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === "light" || saved === "dark") return saved;
  } catch {
    // Storage blocked: treat as "system".
  }
  return "system";
}

export function applyThemeChoice(choice: ThemeChoice): void {
  const root = document.documentElement;

  // "system" = no attribute, so CSS falls back to `color-scheme: light dark`.
  if (choice === "system") delete root.dataset.theme;
  else root.dataset.theme = choice;

  try {
    if (choice === "system") localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, choice);
  } catch {
    // Storage blocked: the choice still applies, it just won't be remembered.
  }
}
