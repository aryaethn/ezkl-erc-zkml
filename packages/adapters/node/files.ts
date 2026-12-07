// Reading EZKL's files from disk, for Node tools (the CLI, scripts, tests).
// The browser reads the same files with the File API (apps/web intake).

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { EzklFiles } from "../src/index.ts";

/** EZKL's default file names: the same ones the Home screen recognises (K1). */
export const EZKL_FILE_NAMES = {
  proof: "proof.json",
  settings: "settings.json",
  vk: "vk.key",
  srs: "kzg.srs",
  onnx: "network.onnx",
  compiledCircuit: "network.compiled",
  /** The compiled Solidity verifier (step E): optional, for verify --evm. */
  verifier: "verifier.bin",
} as const;

export type EzklRole = keyof typeof EZKL_FILE_NAMES;

/** Where each file is: the folder's default name, unless a path is given. */
export function resolveEzklPaths(
  dir: string,
  overrides: Partial<Record<EzklRole, string>> = {},
): Record<EzklRole, string> {
  const paths = {} as Record<EzklRole, string>;
  for (const role of Object.keys(EZKL_FILE_NAMES) as EzklRole[])
    paths[role] = overrides[role] ?? join(dir, EZKL_FILE_NAMES[role]);
  return paths;
}

/** Thrown for a missing or unreadable file: the CLI turns it into exit code 2. */
export class EzklFileError extends Error {}

/**
 * Reads the files the envelope is built from. proof.json, settings.json and
 * vk.key are required; the model and compiled circuit are optional, as on
 * Home (K4).
 */
export function readEzklFiles(paths: Record<EzklRole, string>): EzklFiles {
  const required = (role: EzklRole) => {
    if (!existsSync(paths[role]))
      throw new EzklFileError(
        `Missing ${EZKL_FILE_NAMES[role]}: ${paths[role]}`,
      );
    return readFileSync(paths[role]);
  };
  const optional = (role: EzklRole) =>
    existsSync(paths[role])
      ? new Uint8Array(readFileSync(paths[role]))
      : undefined;
  const json = (role: EzklRole): unknown => {
    try {
      return JSON.parse(required(role).toString("utf8"));
    } catch (error) {
      if (error instanceof EzklFileError) throw error;
      throw new EzklFileError(`${paths[role]} is not valid JSON`);
    }
  };
  return {
    proof: json("proof"),
    settings: json("settings"),
    vk: new Uint8Array(required("vk")),
    onnx: optional("onnx"),
    compiledCircuit: optional("compiledCircuit"),
  };
}
