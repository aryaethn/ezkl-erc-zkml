import { ScreenPlaceholder } from "../../shared/ScreenPlaceholder";

export function VerifyScreen() {
  return (
    <ScreenPlaceholder
      title="Verify"
      purpose="Check the proof in the browser, without freezing the page."
      planned={[
        "WASM verifier result card, run in a Web Worker (Phase 6)",
        "In-browser EVM verifier result card (v1)",
        "Timings, memory note, re-run",
      ]}
    />
  );
}
