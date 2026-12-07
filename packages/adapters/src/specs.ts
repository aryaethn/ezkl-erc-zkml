// Spec pins: which revision of each draft the adapters implement.
// Snapshots of these exact revisions live in /specs (decision F2).

export type StandardId = "erc7992" | "erc8274" | "erc8004" | "erc8183";

export type SpecPin = {
  standard: StandardId;
  title: string;
  /** ethereum/ERCs commit that last touched the file. */
  commit: string;
  /** When that commit was made (UTC date, from GitHub). */
  date: string;
  /** Permanent link to the pinned revision. */
  url: string;
};

function pin(
  standard: StandardId,
  number: number,
  title: string,
  commit: string,
  date: string,
): SpecPin {
  return {
    standard,
    title: `ERC-${number}: ${title}`,
    commit,
    date,
    url: `https://github.com/ethereum/ERCs/blob/${commit}/ERCS/erc-${number}.md`,
  };
}

export const SPEC_PINS = {
  erc7992: pin(
    "erc7992",
    7992,
    "Verifiable ML Model Inference (ZKML)",
    "4c496a2ba187040a99ec1c40b60cc95e07b80f16",
    "2026-01-16",
  ),
  erc8274: pin(
    "erc8274",
    8274,
    "AI Inference Proof Verification",
    "f18931ab2bd4b8c2927b7454a9db20d4f0b4ea90",
    "2026-12-05",
  ),
  erc8004: pin(
    "erc8004",
    8004,
    "Trustless Agents",
    "503591a6e80e6e1affdd6403341e25269141f046",
    "2026-01-25",
  ),
  erc8183: pin(
    "erc8183",
    8183,
    "Agentic Commerce",
    "a078cab5cc8e9581c15f76c091ed96eed28f02f7",
    "2026-03-13",
  ),
} as const satisfies Record<StandardId, SpecPin>;
