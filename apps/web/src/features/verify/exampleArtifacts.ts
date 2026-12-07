import type { ArtifactUrls } from "./protocol";

// The bundled example's verification artifacts (examples/tiny-linear).
// `?url` asks Vite for the file's URL instead of its contents: in development
// it is served from the repo; in a build it is copied into dist/ with a
// content hash. The SRS is the example's TEST SRS (decision W4).
import vkUrl from "../../../../../examples/tiny-linear/artifacts/vk.key?url";
import settingsUrl from "../../../../../examples/tiny-linear/artifacts/settings.json?url";
import srsUrl from "../../../../../examples/tiny-linear/artifacts/kzg.srs?url";
// EZKL's Solidity verifier for it (step E; make_evm_verifier.py).
import verifierUrl from "../../../../../examples/tiny-linear/artifacts/verifier.bin?url";

export const EXAMPLE_ARTIFACTS: ArtifactUrls = {
  vk: vkUrl,
  settings: settingsUrl,
  srs: srsUrl,
  verifier: verifierUrl,
};
