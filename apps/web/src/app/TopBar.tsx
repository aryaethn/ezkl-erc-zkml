import { Link, useRouter } from "@tanstack/react-router";
import { ThemeToggle } from "../shared/theme/ThemeToggle";

// <header> = the page's banner landmark; <nav aria-label> = a named navigation
// landmark. Screen-reader users can jump straight to either.
export function TopBar() {
  // Read the screens from the router itself (not by importing routes.tsx,
  // which imports this file's parent: that would be an import cycle).
  // A route tree *may* have no children, so the type includes undefined.
  const screens = useRouter().routeTree.children ?? [];

  return (
    // Phones: name + theme switch on row 1, the menu on its own row 2.
    // md and up: one row. `order` changes the VISUAL order only; the reading
    // and Tab order stay name, menu, theme switch (the order in the code).
    <header className="flex flex-wrap items-center gap-x-6 gap-y-1 border-b border-line bg-surface-raised px-4 py-2">
      {/* Not an <h1>: each screen's own title is the page's h1. */}
      <span className="font-semibold">ezkl-erc-zkml</span>

      <nav
        aria-label="Main"
        className="order-last -mx-2 w-full overflow-x-auto md:order-none md:mx-0 md:w-auto md:flex-1"
      >
        <ul className="flex gap-1">
          {screens.map((route) => (
            <li key={route.id}>
              {/* <Link> renders a real <a href>: middle-click, "copy link" and
                  "open in new tab" all work. On a normal click it calls
                  history.pushState instead of reloading the page.
                  It sets aria-current="page" itself when its route is active. */}
              <Link
                to={route.fullPath}
                // Links are active by prefix ("/" matches every path), so Home
                // must match exactly.
                activeOptions={{ exact: true }}
                className="block rounded-md px-3 py-1 text-sm text-fg-muted hover:text-fg aria-[current=page]:bg-surface-sunken aria-[current=page]:text-fg"
              >
                {route.options.staticData?.title}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <div className="ml-auto md:ml-0">
        <ThemeToggle />
      </div>
    </header>
  );
}
