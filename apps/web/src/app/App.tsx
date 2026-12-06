import { useState, type ComponentType } from "react";
import { HomeScreen } from "../features/home/HomeScreen";
import { SpecsScreen } from "../features/specs/SpecsScreen";
import { VectorsScreen } from "../features/vectors/VectorsScreen";
import { VerifyScreen } from "../features/verify/VerifyScreen";
import { WorkbenchScreen } from "../features/workbench/WorkbenchScreen";
import type { ScreenId } from "./screens";
import { TopBar } from "./TopBar";

// Record<ScreenId, ...> makes TypeScript require exactly one component per
// screen id: add a screen to screens.ts and this line errors until you map it.
const SCREEN_COMPONENTS: Record<ScreenId, ComponentType> = {
  home: HomeScreen,
  workbench: WorkbenchScreen,
  verify: VerifyScreen,
  vectors: VectorsScreen,
  specs: SpecsScreen,
};

function App() {
  // TEMPORARY navigation (Phase 1): the current screen lives only in memory.
  // Phase 2 moves it into the URL.
  const [screen, setScreen] = useState<ScreenId>("home");
  const Screen = SCREEN_COMPONENTS[screen];

  return (
    // min-h-dvh: at least the full visible viewport height ("dynamic" vh, which
    // accounts for mobile browser toolbars appearing and disappearing).
    <div className="flex min-h-dvh flex-col">
      <TopBar current={screen} onNavigate={setScreen} />
      {/* <main> = the main landmark: one per page, wraps the screen content. */}
      <main className="flex-1 p-4">
        <Screen />
      </main>
    </div>
  );
}

export default App;
