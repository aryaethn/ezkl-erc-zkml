import { ScreenPlaceholder } from "../../shared/ScreenPlaceholder";

export function HomeScreen() {
  return (
    <ScreenPlaceholder
      title="Home"
      purpose="Start here: load a bundled example or drop your own EZKL artifacts."
      planned={[
        "Example gallery (small classifier, regression model)",
        "Drop zone for EZKL artifacts (Phase 7)",
        "One-click load of a verified example",
      ]}
    />
  );
}
