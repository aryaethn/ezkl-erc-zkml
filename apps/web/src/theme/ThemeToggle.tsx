import { useState } from "react";
import { applyThemeChoice, readThemeChoice, type ThemeChoice } from "./theme";

const OPTIONS: { value: ThemeChoice; label: string }[] = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

// A segmented control built from native radio buttons:
// - <fieldset> + <legend> name the group for screen readers ("Theme").
// - Radios give arrow-key navigation and "1 of 3" announcements for free.
// - The <input> is visually hidden (sr-only) but still focusable; the <label>
//   around it is what you see and click.
export function ThemeToggle() {
  // Passing the function (not calling it) means it runs only on first render.
  const [choice, setChoice] = useState<ThemeChoice>(readThemeChoice);

  function select(next: ThemeChoice) {
    setChoice(next); // React state: re-renders the toggle
    applyThemeChoice(next); // DOM + storage: switches the actual theme
  }

  return (
    <fieldset className="inline-flex rounded-lg border border-line bg-surface-sunken p-0.5">
      <legend className="sr-only">Theme</legend>
      {OPTIONS.map((option) => (
        <label
          key={option.value}
          className="cursor-pointer rounded-md px-3 py-1 text-sm text-fg-muted has-checked:bg-surface-raised has-checked:text-fg has-checked:shadow-sm has-focus-visible:outline-2 has-focus-visible:outline-accent"
        >
          <input
            type="radio"
            name="theme"
            value={option.value}
            checked={choice === option.value}
            onChange={() => select(option.value)}
            className="sr-only"
          />
          {option.label}
        </label>
      ))}
    </fieldset>
  );
}
