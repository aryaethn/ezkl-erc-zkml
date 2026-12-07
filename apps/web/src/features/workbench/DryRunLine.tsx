import type { CallRun } from "@ezkl-erc-zkml/adapters/dry-run";
import { HexValue } from "../../shared/HexValue";
import { StatusBadge } from "../../shared/ui/StatusBadge";

/** One executed call: did it do what the adapter predicted? */
export function DryRunLine({ run }: { run: CallRun }) {
  const { execution } = run;
  return (
    <div className="space-y-1 text-xs">
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <StatusBadge status={run.matches ? "pass" : "fail"}>
          {run.matches ? "executed as predicted" : "differs"}
        </StatusBadge>
        <span className="text-fg-muted">
          {execution.kind === "success" ? "succeeded" : "reverted"},{" "}
          {execution.gasUsed.toLocaleString("en-US")} gas
        </span>
      </p>
      {run.difference && <p className="text-fail">{run.difference}</p>}
      {execution.kind === "revert" && execution.data !== "0x" && (
        <HexValue value={execution.data} label="revert data" />
      )}
    </div>
  );
}
