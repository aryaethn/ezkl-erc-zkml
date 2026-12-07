import { diffValues } from "@ezkl-erc-zkml/adapters";

/** Two rows, pack vs kit, with only the differing parts highlighted. */
export function DiffValue({
  expected,
  actual,
}: {
  expected: string;
  actual: string;
}) {
  const view = diffValues(expected, actual);
  const row = (label: string, segments: typeof view.expected) => (
    <div className="grid grid-cols-[3rem_minmax(0,1fr)] gap-2">
      <span className="text-fg-muted">{label}</span>
      <code className="font-mono break-all">
        {segments.map((segment, index) =>
          // <mark>: text highlighted for its relevance. The summary above
          // says the same in words, for anyone who can't see the colour.
          segment.changed ? (
            <mark key={index} className="rounded-sm bg-warn/25 text-fg">
              {segment.text}
            </mark>
          ) : (
            <span key={index}>{segment.text}</span>
          ),
        )}
      </code>
    </div>
  );
  return (
    <div className="space-y-1 text-xs">
      <p className="text-fg-muted">{view.summary}</p>
      {row("pack", view.expected)}
      {row("kit", view.actual)}
    </div>
  );
}
