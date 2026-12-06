// The app's screens, in nav order. Single source of truth: the nav, the
// ScreenId type and App's screen map all derive from this list.

export const SCREENS = [
  { id: "home", label: "Home" },
  { id: "workbench", label: "Workbench" },
  { id: "verify", label: "Verify" },
  { id: "vectors", label: "Vectors" },
  { id: "specs", label: "Specs" },
] as const;
// `as const` keeps the literal values ("home", not just string) so TypeScript
// can derive the union type below.

// "home" | "workbench" | "verify" | "vectors" | "specs"
export type ScreenId = (typeof SCREENS)[number]["id"];
