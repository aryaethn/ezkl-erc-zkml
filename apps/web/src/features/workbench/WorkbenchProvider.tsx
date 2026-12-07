import {
  useEffect,
  useMemo,
  useReducer,
  useState,
  type ReactNode,
} from "react";
import { WorkbenchContext, type GeneratedPack } from "./workbenchContext";
import { draftReducer, initialDraft } from "./workbenchDraft";

export function WorkbenchProvider({ children }: { children: ReactNode }) {
  const [draft, dispatch] = useReducer(draftReducer, initialDraft);
  const [generatedPack, setGeneratedPack] = useState<GeneratedPack | null>(
    null,
  );

  // Dropped files are reachable through blob: URLs, which keep the file data
  // in memory until revoked. When the files are replaced (or the app closes),
  // the cleanup frees the old ones.
  const { artifacts, source } = draft;
  useEffect(() => {
    if (source.kind !== "files") return;
    return () => {
      for (const url of Object.values(artifacts)) URL.revokeObjectURL(url);
    };
  }, [artifacts, source.kind]);

  // useMemo here is about IDENTITY, not speed: a new object every render would
  // make every context reader re-render even when the draft did not change.
  const value = useMemo(
    () => ({ draft, dispatch, generatedPack, setGeneratedPack }),
    [draft, generatedPack],
  );

  // React 19: the context object itself is the provider component.
  return <WorkbenchContext value={value}>{children}</WorkbenchContext>;
}
