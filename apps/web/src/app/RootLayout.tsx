import { HeadContent, Outlet } from "@tanstack/react-router";
import { TanStackRouterDevtools } from "@tanstack/react-router-devtools";
import { WorkbenchProvider } from "../features/workbench/WorkbenchProvider";
import { SecurityNotice } from "./SecurityNotice";
import { TopBar } from "./TopBar";
import { useFocusHeadingOnNavigate } from "./useFocusHeadingOnNavigate";

// The layout every screen renders inside (the root route's component).
export function RootLayout() {
  useFocusHeadingOnNavigate();

  return (
    <>
      {/* Renders the matched routes' <title> (React 19 hoists it into <head>). */}
      <HeadContent />
      <div className="flex min-h-dvh flex-col">
        <TopBar />
        <SecurityNotice />
        <main className="flex-1 p-4">
          {/* The matched child route's component renders here. */}
          {/* Above the routes, so its state outlives screen changes (K3). */}
          <WorkbenchProvider>
            <Outlet />
          </WorkbenchProvider>
        </main>
      </div>
      {/* Shows only in development; omitted from production builds. */}
      <TanStackRouterDevtools position="bottom-right" />
    </>
  );
}
