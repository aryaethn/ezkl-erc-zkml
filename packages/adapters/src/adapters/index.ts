import type { StandardId } from "../specs.ts";
import { erc7992Adapter } from "./erc7992.ts";
import { erc8004Adapter } from "./erc8004.ts";
import { erc8183Adapter } from "./erc8183.ts";
import { erc8274Adapter } from "./erc8274.ts";
import type { Adapter } from "./types.ts";

/** Every adapter, in Workbench column order (Phase 5). */
export const ADAPTERS = {
  erc7992: erc7992Adapter,
  erc8274: erc8274Adapter,
  erc8004: erc8004Adapter,
  erc8183: erc8183Adapter,
} as const satisfies Record<StandardId, Adapter>;
