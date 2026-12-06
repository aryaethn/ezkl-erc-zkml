import { ScreenPlaceholder } from "../../shared/ScreenPlaceholder";

export function WorkbenchScreen() {
  return (
    <ScreenPlaceholder
      title="Workbench"
      purpose="One proof envelope, projected live into four ERC standards."
      planned={[
        "Left: envelope editor (Phase 3)",
        "Centre: ERC-7992, ERC-8274, ERC-8004 and ERC-8183 side by side (Phases 4-5)",
        "Right: mapping issues panel (Phase 8)",
      ]}
    />
  );
}
