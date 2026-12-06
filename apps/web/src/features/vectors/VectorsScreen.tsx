import { ScreenPlaceholder } from "../../shared/ScreenPlaceholder";

export function VectorsScreen() {
  return (
    <ScreenPlaceholder
      title="Vectors"
      purpose="Conformance vectors: valid and invalid cases, checked by every adapter."
      planned={[
        "Table of cases with pass or fail per adapter (Phase 9)",
        "Generate and download a vector pack",
        "Import a pack and re-run it against the current spec pins",
      ]}
    />
  );
}
