import { ScreenPlaceholder } from "../../shared/ScreenPlaceholder";

export function SpecsScreen() {
  return (
    <ScreenPlaceholder
      title="Specs"
      purpose="Which revision of each draft standard the adapters are pinned to."
      planned={[
        "One row per standard: pinned revision, latest revision, diff (v1)",
        "Move a pin and see which vectors now fail",
      ]}
    />
  );
}
