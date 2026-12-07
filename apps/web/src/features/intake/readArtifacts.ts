import { loadEzklArtifacts, type EzklLoad } from "@ezkl-erc-zkml/adapters";
import type { DraftSource } from "../workbench/workbenchDraft";
import type { ArtifactUrls } from "../verify/protocol";
import type { ArtifactRole } from "./artifactRoles";

export type RequiredFiles = Record<"proof" | "settings" | "vk" | "srs", File> &
  Partial<Record<ArtifactRole, File>>;

const hex = (bytes: Uint8Array) =>
  Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");

/** Turns errors (including schema errors with an `issues` list) into one sentence. */
function readable(error: unknown): string {
  if (
    error &&
    typeof error === "object" &&
    "issues" in error &&
    Array.isArray(error.issues)
  ) {
    return error.issues
      .map((issue: { message: string }) => issue.message)
      .join("; ");
  }
  return error instanceof Error ? error.message : String(error);
}

/**
 * Reads the chosen files IN THE BROWSER (nothing is uploaded anywhere, as the
 * product spec requires) and derives the envelope parts from them.
 */
export async function readArtifacts(files: RequiredFiles) {
  const bytes = async (file: File) => new Uint8Array(await file.arrayBuffer());
  const json = async (file: File, name: string): Promise<unknown> => {
    try {
      return JSON.parse(await file.text());
    } catch (cause) {
      throw new Error(`${name} is not valid JSON`, { cause });
    }
  };

  // A fresh random nonce for every load (K6): ERC-7992's replay protection.
  const nonce = `0x${hex(crypto.getRandomValues(new Uint8Array(32)))}` as const;

  let load: EzklLoad;
  try {
    load = loadEzklArtifacts(
      {
        proof: await json(files.proof, "proof.json"),
        settings: await json(files.settings, "settings.json"),
        vk: await bytes(files.vk),
        onnx: files.onnx && (await bytes(files.onnx)),
        compiledCircuit: files.compiled && (await bytes(files.compiled)),
      },
      nonce,
    );
  } catch (error) {
    // `cause` keeps the original error (and its stack) attached for debugging.
    throw new Error(readable(error), { cause: error });
  }

  // SHA-256 of the SRS (K5), with the browser's built-in, native Web Crypto.
  const srsSha256 = hex(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", await files.srs.arrayBuffer()),
    ),
  );

  // blob: URLs let the worker fetch these in-memory files like any other URL.
  const artifacts: ArtifactUrls = {
    vk: URL.createObjectURL(files.vk),
    settings: URL.createObjectURL(files.settings),
    srs: URL.createObjectURL(files.srs),
    // Optional (step E): without it, the Verify screen runs WASM only.
    ...(files.verifier && { verifier: URL.createObjectURL(files.verifier) }),
  };
  const source: DraftSource = {
    kind: "files",
    names: Object.values(files).map((file) => file.name),
    srsSha256,
  };
  return { load, artifacts, source };
}
