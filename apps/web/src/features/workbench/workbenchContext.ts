import { createContext, useContext, type ActionDispatch } from "react";
import type { DraftAction, DraftState } from "./workbenchDraft";

// Context (decision K3): the Workbench draft, available to every screen under
// <WorkbenchProvider>. Home loads files into it; the Workbench shows it.
// Cost: every component that reads this context re-renders when it changes.

export type WorkbenchValue = {
  draft: DraftState;
  dispatch: ActionDispatch<[action: DraftAction]>;
};

export const WorkbenchContext = createContext<WorkbenchValue | null>(null);

export function useWorkbench(): WorkbenchValue {
  const value = useContext(WorkbenchContext);
  // Fail loudly: a missing provider is a wiring bug, not a runtime state.
  if (!value)
    throw new Error("useWorkbench must be used inside <WorkbenchProvider>");
  return value;
}
