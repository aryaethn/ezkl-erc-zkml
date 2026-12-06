import { ERC7992_QUOTES } from "./adapters/erc7992.ts";
import { ERC8004_QUOTES } from "./adapters/erc8004.ts";
import {
  ERC8183_QUOTES,
  ERC8274_SETTLEMENT_QUOTES,
} from "./adapters/erc8183.ts";
import { ERC8274_QUOTES } from "./adapters/erc8274.ts";
import type { MappingChoices } from "./mappingChoices.ts";
import type { StandardId } from "./specs.ts";

// Mapping issues (Phase 8, decisions M1 B + M2 A): every place where moving one
// proof between the four standards needs a choice that someone else could make
// differently. Unlike checks, they do not depend on the envelope's data: they
// are about the MAPPING, so they are the same for every proof.

/**
 * conflict: the standards don't line up; something is converted or lost.
 * gap: one spec leaves it open, and the kit fills it in.
 * convention: the spec allows several values, and the kit picks one.
 */
export type IssueKind = "conflict" | "gap" | "convention";

/** Where a mapping shows up, so the UI can highlight it (M5). */
export type IssueTarget =
  /** A Workbench field, by dotted path ("inference.output", "scenario.agentId"). */
  | { in: "envelope"; field: string }
  /** A call argument or record, by name, in one standard's column. */
  | { in: StandardId; name: string };

export type IssueQuote = { standard: StandardId; text: string };

export type IssueOption<Id extends string = string> = {
  id: Id;
  label: string;
  /** What choosing it means, in one or two sentences. */
  consequence: string;
};

type IssueBase = {
  id: string;
  title: string;
  kind: IssueKind;
  /** The disagreement, in plain words. */
  problem: string;
  /** The decision log entry that settled the kit's choice ("G1"). */
  decision: string;
  /** Exact text from the pinned snapshots (a test checks each one). */
  quotes: readonly IssueQuote[];
  affects: readonly IssueTarget[];
};

/** Live (M3 C): its options are the values of one key of MappingChoices. */
type LiveIssue<K extends keyof MappingChoices> = IssueBase & {
  choice: K;
  options: readonly IssueOption<MappingChoices[K]>[];
};

/**
 * Either documented only (the kit's choice is fixed: `kitChoice`), or live
 * (the current choice lives in MappingChoices[choice]). The mapped type
 * builds one LiveIssue per key, so a live issue's option ids can only be
 * values its key allows.
 */
export type MappingIssue =
  | (IssueBase & {
      choice?: undefined;
      options: readonly IssueOption[];
      kitChoice: string;
    })
  | { [K in keyof MappingChoices]: LiveIssue<K> }[keyof MappingChoices];

const q = (standard: StandardId, text: string): IssueQuote => ({
  standard,
  text,
});

export const MAPPING_ISSUES: readonly MappingIssue[] = [
  {
    id: "input-hash",
    title: "Is ERC-8274 inputHash the same as ERC-7992 inputCommitment?",
    kind: "gap",
    decision: "G1",
    problem:
      "ERC-8274 leaves the input hash scheme to each backend. ERC-7992 already commits to the input, with a nonce folded in.",
    quotes: [
      q("erc8274", ERC8274_QUOTES.inputHash),
      q("erc7992", ERC7992_QUOTES.inputCommitment),
    ],
    affects: [
      { in: "envelope", field: "inference.inputCommitment" },
      { in: "erc7992", name: "inputCommitment" },
      { in: "erc8274", name: "inputHash" },
    ],
    choice: "inputHash",
    options: [
      {
        id: "inputCommitment",
        label: "Reuse the ERC-7992 inputCommitment",
        consequence:
          "One value in both standards. It includes the nonce, so two uses of the same input give different hashes.",
      },
      {
        id: "ezklInputHash",
        label: "Use EZKL's own input hash (instances[0])",
        consequence:
          "Native to the proof, but it has no nonce: the same input always gives the same inputHash, so observers can link every use of one input. The bridge must rebuild inputCommitment from it and the nonce.",
      },
    ],
  },
  {
    id: "output-hash",
    title: "Is ERC-8274 outputHash keccak256 of the ERC-7992 output?",
    kind: "gap",
    decision: "G1",
    problem:
      "ERC-8274 leaves the output hash scheme to each backend. ERC-7992's output is ABI-encoded bytes, so the hash depends on which encoding gets hashed.",
    quotes: [
      q("erc8274", ERC8274_QUOTES.outputHash),
      q("erc7992", ERC7992_QUOTES.output),
    ],
    affects: [
      { in: "envelope", field: "inference.output" },
      { in: "erc7992", name: "output" },
      { in: "erc8274", name: "outputHash" },
    ],
    choice: "outputHash",
    options: [
      {
        id: "keccakOutput",
        label: "keccak256 of the ABI-encoded output",
        consequence:
          "Hashes exactly the bytes ERC-7992 verifies, so the bridge checks one keccak256 and nothing else.",
      },
      {
        id: "keccakPackedOutputs",
        label: "keccak256 of the packed output values",
        consequence:
          "Matches contracts that hash raw values, but the bridge must decode the output and re-pack it before comparing.",
      },
    ],
  },
  {
    id: "request-hash",
    title: "Should ERC-8004 requestHash be the ERC-7992 inferenceId?",
    kind: "conflict",
    decision: "H1",
    problem:
      "ERC-8004's requestHash commits to the request data, which must hold everything the validator needs. inferenceId commits only to (modelId, inputCommitment, output): not to the proof or the verifier.",
    quotes: [
      q("erc8004", ERC8004_QUOTES.requestHash),
      q("erc8004", ERC8004_QUOTES.requestURI),
      q("erc7992", ERC7992_QUOTES.inferenceId),
    ],
    affects: [
      { in: "erc7992", name: "inferenceId" },
      { in: "erc8004", name: "requestHash" },
      { in: "erc8004", name: "request document" },
    ],
    choice: "requestHash",
    options: [
      {
        id: "requestDocument",
        label: "Hash the request document (it contains inferenceId)",
        consequence:
          "Commits to the proof and the verifier address too. requestHash differs from inferenceId, so you find inferenceId inside the document.",
      },
      {
        id: "inferenceId",
        label: "requestHash = inferenceId",
        consequence:
          "A direct link between the two standards, but the proof and verifier in the request document are not committed: they can be swapped without changing requestHash.",
      },
    ],
  },
  {
    id: "output-in-proof",
    title: "ERC-8274 verify() receives only a hash of the output",
    kind: "conflict",
    decision: "G2",
    problem:
      "ERC-7992 verifyInference needs the full output bytes, but ERC-8274 verify() receives only outputHash. Something else has to carry the output.",
    quotes: [
      q("erc8274", ERC8274_QUOTES.outputHash),
      q("erc7992", ERC7992_QUOTES.output),
    ],
    affects: [
      { in: "erc7992", name: "output" },
      { in: "erc8274", name: "outputHash" },
      { in: "erc8274", name: "proof" },
    ],
    kitChoice: "inProof",
    options: [
      {
        id: "inProof",
        label:
          "Carry it in proof: abi.encode(bytes output, bytes erc7992Proof)",
        consequence:
          "Fits the interface unchanged. The bridge checks the output against outputHash, then passes it to ERC-7992.",
      },
      {
        id: "inMetadata",
        label: "Carry it in metadata",
        consequence:
          "Also fits, but metadata describes the verifier configuration and feeds agentProofProfile, so the profile would change on every inference.",
      },
      {
        id: "extendInterface",
        label: "Ask ERC-8274 for a variant that takes the full output",
        consequence: "Lossless and explicit, but needs a change to the spec.",
      },
    ],
  },
  {
    id: "agent-id",
    title: "agentId is uint256 in ERC-8004 but bytes32 in ERC-8274",
    kind: "conflict",
    decision: "G4",
    problem:
      "One agent, two id types: ERC-8004's agentId is an ERC-721 tokenId (uint256), while ERC-8274's IAgentVerifier takes a bytes32.",
    quotes: [
      q("erc8004", ERC8004_QUOTES.agentId),
      q("erc8274", ERC8274_QUOTES.uintIds),
    ],
    affects: [
      { in: "envelope", field: "scenario.agentId" },
      { in: "erc8004", name: "agentId" },
      { in: "erc8274", name: "agentId" },
    ],
    kitChoice: "bytes32Cast",
    options: [
      {
        id: "bytes32Cast",
        label: "bytes32(agentId): the same number, left-padded",
        consequence:
          "Reversible and follows ERC-8274's advice, but drops which registry issued the id.",
      },
      {
        id: "registryScoped",
        label: "keccak256(abi.encode(chain, identityRegistry, agentId))",
        consequence:
          "Unique across registries and chains, but one-way: the ERC-8004 id can't be read back out.",
      },
    ],
  },
  {
    id: "task-id",
    title: "ERC-8274 taskId for an ERC-8183 jobId",
    kind: "convention",
    decision: "G4",
    problem:
      "ERC-8183 jobs have uint256 ids; ERC-8274 binds each verification to a bytes32 taskId.",
    quotes: [
      q("erc8183", ERC8183_QUOTES.jobIdType),
      q("erc8274", ERC8274_QUOTES.taskIdExample),
    ],
    affects: [
      { in: "envelope", field: "scenario.jobId" },
      { in: "erc8183", name: "jobId" },
      { in: "erc8274", name: "taskId" },
    ],
    kitChoice: "bytes32Cast",
    options: [
      {
        id: "bytes32Cast",
        label: "bytes32(jobId)",
        consequence: "What ERC-8274's own ERC-8183 example does.",
      },
      {
        id: "contractScoped",
        label: "keccak256(abi.encode(commerceContract, jobId))",
        consequence:
          "Unique across commerce contracts that reuse job numbers, but differs from ERC-8274's example.",
      },
    ],
  },
  {
    id: "score",
    title: "ERC-8004 response: pass/fail, or a 0-100 scale?",
    kind: "convention",
    decision: "H2",
    problem:
      "A proof either verifies or it doesn't, but ERC-8004 allows any value from 0 to 100.",
    quotes: [q("erc8004", ERC8004_QUOTES.response)],
    affects: [{ in: "erc8004", name: "response" }],
    kitChoice: "binary",
    options: [
      {
        id: "binary",
        label: "100 or 0",
        consequence: "Matches a yes/no proof; readers need no scale.",
      },
      {
        id: "graded",
        label: "Scale by the share of checks that passed",
        consequence:
          "More detail, but a half-valid proof is not half-trustworthy: one failed check means the output is not proven.",
      },
    ],
  },
  {
    id: "tag",
    title: "Which ERC-8004 tag marks a proof-based validation?",
    kind: "convention",
    decision: "H3",
    problem:
      "ERC-8004's tag is free text. ERC-8274 already names backends with proofSystem() strings.",
    quotes: [
      q("erc8004", ERC8004_QUOTES.tag),
      q("erc8274", ERC8274_QUOTES.proofSystemFormat),
    ],
    affects: [
      { in: "erc8004", name: "tag" },
      { in: "erc8274", name: "proofSystem()" },
    ],
    kitChoice: "proofSystem",
    options: [
      {
        id: "proofSystem",
        label: '"zk/ezkl", the ERC-8274 proofSystem()',
        consequence:
          'One vocabulary in both standards, and filtering by paradigm ("zk/") works.',
      },
      {
        id: "erc7992Name",
        label: '"ezkl-halo2-kzg-bn254-v1", the ERC-7992 proof-system name',
        consequence:
          "More precise (curve, commitment scheme), but a second vocabulary.",
      },
      {
        id: "empty",
        label: "An empty tag",
        consequence:
          "Allowed, but indexers can't tell proof-based validations from the rest.",
      },
    ],
  },
  {
    id: "deliverable",
    title: "What is the ERC-8183 deliverable?",
    kind: "gap",
    decision: "I1",
    problem:
      "ERC-8183's deliverable is any bytes32 reference to the work. For a proven inference, several values fit.",
    quotes: [
      q("erc8183", ERC8183_QUOTES.deliverable),
      q("erc7992", ERC7992_QUOTES.inferenceId),
    ],
    affects: [
      { in: "erc7992", name: "inferenceId" },
      { in: "erc8183", name: "deliverable" },
    ],
    kitChoice: "inferenceId",
    options: [
      {
        id: "inferenceId",
        label: "The ERC-7992 inferenceId",
        consequence:
          "Names the exact (model, input, output) triple, and anyone can recompute it.",
      },
      {
        id: "requestHash",
        label: "The ERC-8004 requestHash",
        consequence:
          "Points at the full validation request, but exists only once a validation has been requested.",
      },
      {
        id: "outputHash",
        label: "The ERC-8274 outputHash",
        consequence:
          "Short, but doesn't say which model or input produced the output.",
      },
    ],
  },
  {
    id: "settlement",
    title: "ERC-8183 reason, and what an invalid proof does to the job",
    kind: "convention",
    decision: "I2, I3",
    problem:
      "ERC-8183's reason is optional. ERC-8274 suggests its verificationDigest, and says an invalid proof should leave the job open rather than reject it, unless only the provider can present proofs.",
    quotes: [
      q("erc8183", ERC8183_QUOTES.reason),
      q("erc8274", ERC8274_SETTLEMENT_QUOTES.digestAsReason),
      q("erc8274", ERC8274_SETTLEMENT_QUOTES.refuseOnFalse),
      q("erc8274", ERC8274_SETTLEMENT_QUOTES.rejectIfProviderOnly),
    ],
    affects: [
      { in: "erc8274", name: "verificationDigest" },
      { in: "erc8183", name: "reason" },
    ],
    kitChoice: "refuse",
    options: [
      {
        id: "refuse",
        label:
          "Complete with the digest; on an invalid proof, refuse and leave the job open",
        consequence:
          "Anyone can present a proof, so a bad presentation can't sink a good job. If no valid proof ever arrives, the job ends at expiry.",
      },
      {
        id: "reject",
        label: "Complete or reject, both with the digest",
        consequence:
          "Settles sooner, but is only safe when only the provider can present; otherwise anyone could get a job rejected with a bad proof.",
      },
      {
        id: "noReason",
        label: "Complete with reason = bytes32(0)",
        consequence:
          "Allowed, but observers lose the link to the verification.",
      },
    ],
  },
];

/** The option in effect: the user's choice for live issues, else the kit's. */
export function chosenOptionId(
  issue: MappingIssue,
  choices: MappingChoices,
): string {
  return issue.choice === undefined ? issue.kitChoice : choices[issue.choice];
}
