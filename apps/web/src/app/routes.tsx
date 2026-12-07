import {
  createRootRoute,
  createRoute,
  createRouter,
} from "@tanstack/react-router";
import { HomeScreen } from "../features/home/HomeScreen";
import { SpecsScreen } from "../features/specs/SpecsScreen";
import { VectorsScreen } from "../features/vectors/VectorsScreen";
import { VerifyScreen } from "../features/verify/VerifyScreen";
import { WorkbenchScreen } from "../features/workbench/WorkbenchScreen";
import { NotFoundScreen } from "./NotFoundScreen";
import { RootLayout } from "./RootLayout";

// This file only DEFINES routes; components live in their own files, which
// keeps Fast Refresh working (it can only hot-swap component-only modules).

const APP_NAME = "ezkl-erc-zkml";

// --- Root route: the layout every screen renders inside -----------------------

const rootRoute = createRootRoute({
  component: RootLayout,
  notFoundComponent: NotFoundScreen,
});

// --- Screen routes -----------------------------------------------------------

// Shared options for a screen: its title, used both by the nav (staticData)
// and by the browser tab / history entry (head).
function screen(title: string) {
  return {
    staticData: { title },
    head: () => ({ meta: [{ title: `${title} · ${APP_NAME}` }] }),
  };
}

const homeRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  component: HomeScreen,
  ...screen("Home"),
});
const workbenchRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/workbench",
  component: WorkbenchScreen,
  ...screen("Workbench"),
});
const verifyRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/verify",
  component: VerifyScreen,
  ...screen("Verify"),
});
const vectorsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/vectors",
  component: VectorsScreen,
  ...screen("Vectors"),
});
const specsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/specs",
  component: SpecsScreen,
  ...screen("Specs"),
});

// --- Router ------------------------------------------------------------------

// Single source of truth for the screens: this order is the nav order, and
// each route's staticData.title is both its nav label and its tab title.
const routeTree = rootRoute.addChildren([
  homeRoute,
  workbenchRoute,
  // Back in v1 step E: WASM and Solidity verifiers side by side (E4).
  verifyRoute,
  vectorsRoute,
  specsRoute,
]);

export const router = createRouter({
  routeTree,
  // The same base path Vite built with ("/" locally, "/ezkl-erc-zkml/" on
  // GitHub Pages), so "/ezkl-erc-zkml/workbench" matches the Workbench route.
  basepath: import.meta.env.BASE_URL,
});

// Declaration merging: teaches TanStack Router's own types about OUR routes and
// staticData, so <Link to="/typo"> and staticData.title are type-checked.
declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
  interface StaticDataRouteOption {
    title?: string;
  }
}
