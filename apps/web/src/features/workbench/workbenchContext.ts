import type { VectorPack } from "@ezkl-erc-zkml/adapters";
import { createContext, useContext, type ActionDispatch } from "react";
import type { DraftAction, DraftState } from "./workbenchDraft";

// Context (decision K3): the Workbench draft, available to every screen under
// <WorkbenchProvider>. Home loads files into it; the Workbench shows it.
// Cost: every component that reads this context re-renders when it changes.

/** The last pack built on the Vectors screen, and what it was built from. */
export type GeneratedPack = {
  pack: VectorPack;
  /** The exact file text (what Download saves). */
  json: string;
  /** The inputs it was built from, to tell when the draft has moved on. */
  inputsKey: string;
  /** Where the evidence came from, in words. */
  source: string;
};

export type WorkbenchValue = {
  draft: DraftState;
  dispatch: ActionDispatch<[action: DraftAction]>;
  /**
   * Kept here, above the screens, so "Open in Workbench" and coming back
   * does not lose it. Not in the draft: it is a RESULT, derived from the draft
   * plus verification, not something the user types.
   */
  generatedPack: GeneratedPack | null;
  setGeneratedPack: (pack: GeneratedPack | null) => void;
};

export const WorkbenchContext = createContext<WorkbenchValue | null>(null);

export function useWorkbench(): WorkbenchValue {
  const value = useContext(WorkbenchContext);
  // Fail loudly: a missing provider is a wiring bug, not a runtime state.
  if (!value)
    throw new Error("useWorkbench must be used inside <WorkbenchProvider>");
  return value;
}
