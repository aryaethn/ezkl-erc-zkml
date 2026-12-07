// The EZKL files the kit understands, recognised by their default file names
// (decision K1). Files with other names get assigned by hand.

export const ARTIFACT_ROLES = [
  {
    role: "proof",
    fileName: "proof.json",
    required: true,
    purpose: "the proof and its public values",
  },
  {
    role: "settings",
    fileName: "settings.json",
    required: true,
    purpose: "circuit settings, read by the verifier",
  },
  {
    role: "vk",
    fileName: "vk.key",
    required: true,
    purpose: "verifying key (gives vkHash)",
  },
  {
    role: "srs",
    fileName: "kzg.srs",
    required: true,
    purpose: "structured reference string, read by the verifier",
  },
  {
    role: "onnx",
    fileName: "network.onnx",
    required: false,
    purpose: "the model (gives modelHash)",
  },
  {
    role: "compiled",
    fileName: "network.compiled",
    required: false,
    purpose: "compiled circuit (gives circuitHash)",
  },
  {
    role: "verifier",
    fileName: "verifier.bin",
    required: false,
    purpose:
      "compiled Solidity verifier: hex, or Foundry / solc JSON (for the EVM check)",
  },
] as const;

export type ArtifactRole = (typeof ARTIFACT_ROLES)[number]["role"];

export function roleForFileName(name: string): ArtifactRole | null {
  return (
    ARTIFACT_ROLES.find((r) => r.fileName === name.toLowerCase())?.role ?? null
  );
}
