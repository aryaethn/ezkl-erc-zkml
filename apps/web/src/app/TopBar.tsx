import { ThemeToggle } from "../shared/theme/ThemeToggle";
import { SCREENS, type ScreenId } from "./screens";

type TopBarProps = {
  current: ScreenId;
  onNavigate: (screen: ScreenId) => void;
};

// <header> = the page's banner landmark; <nav aria-label> = a named navigation
// landmark. Screen-reader users can jump straight to either.
export function TopBar({ current, onNavigate }: TopBarProps) {
  return (
    <header className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-line bg-surface-raised px-4 py-2">
      {/* Not an <h1>: each screen's own title is the page's h1. */}
      <span className="font-semibold">ezkl-erc-zkml</span>

      <nav aria-label="Main" className="flex-1">
        <ul className="flex flex-wrap gap-1">
          {SCREENS.map((screen) => (
            <li key={screen.id}>
              {/* <button>, not <a>: with no URLs yet, these change state rather
                  than go somewhere. They become links in Phase 2 (routing). */}
              <button
                type="button"
                onClick={() => onNavigate(screen.id)}
                aria-current={screen.id === current ? "page" : undefined}
                className="rounded-md px-3 py-1 text-sm text-fg-muted hover:text-fg aria-[current=page]:bg-surface-sunken aria-[current=page]:text-fg"
              >
                {screen.label}
              </button>
            </li>
          ))}
        </ul>
      </nav>

      <ThemeToggle />
    </header>
  );
}
