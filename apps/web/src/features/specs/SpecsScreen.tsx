import {
  ADAPTERS,
  defaultScenario,
  ezklV22TinyLinear,
  SPEC_PINS,
  type StandardId,
} from "@ezkl-erc-zkml/adapters";
import { ExternalLink } from "lucide-react";
import { Card } from "../../shared/ui/Card";

const REPO = "https://github.com/aryaethn/ezkl-erc-zkml";

/** What each draft owns, in one line (from the product spec). */
const ROLE: Record<StandardId, string> = {
  erc7992:
    "Model registry and zero-knowledge inference verification: the proof itself.",
  erc8274:
    "A backend-neutral verifier interface, plus an agent layer that emits a verification digest.",
  erc8004:
    "Agent identity, reputation and validation: a validator records its verdict on-chain.",
  erc8183:
    "Job escrow with an evaluator, who completes or rejects a submitted job.",
};

// The calls the kit builds for each standard, read from the adapters
// themselves (on the bundled example), so this list cannot go out of date.
const CALLS = Object.fromEntries(
  Object.entries(ADAPTERS).map(([standard, adapter]) => [
    standard,
    [
      ...new Set(
        adapter(ezklV22TinyLinear, defaultScenario).calls.map(
          (call) => call.signature.split("(")[0]!,
        ),
      ),
    ],
  ]),
) as Record<StandardId, string[]>;

const STANDARDS = Object.keys(SPEC_PINS) as StandardId[];

export function SpecsScreen() {
  return (
    <div className="space-y-6">
      <div className="max-w-3xl space-y-2">
        <h1 tabIndex={-1} className="text-2xl font-semibold">
          Specs
        </h1>
        <p className="text-fg-muted">
          All four standards are drafts, so each adapter follows one exact
          revision. A byte-for-byte snapshot of that revision lives in the
          repository, and the tests check every quoted sentence against it. When
          a draft changes, the pin moves on purpose, and the vector pack shows
          exactly which outputs changed.
        </p>
      </div>

      <ul className="grid gap-4 md:grid-cols-2">
        {STANDARDS.map((standard) => {
          const pin = SPEC_PINS[standard];
          const [number, name] = pin.title.split(": ");
          const file = `erc-${number!.slice(4)}.md`;
          return (
            <li key={standard}>
              <Card
                as="article"
                aria-labelledby={`${standard}-spec`}
                className="h-full space-y-3 p-4"
              >
                <header>
                  <p className="font-mono text-xs text-accent">{number}</p>
                  <h2 id={`${standard}-spec`} className="font-semibold">
                    {name}
                  </h2>
                  <p className="mt-1 text-sm text-fg-muted">{ROLE[standard]}</p>
                </header>

                <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm">
                  <dt className="text-fg-muted">Pinned revision</dt>
                  <dd>
                    <code className="font-mono">{pin.commit.slice(0, 8)}</code>,
                    committed{" "}
                    <time dateTime={pin.date}>{formatDate(pin.date)}</time>
                  </dd>
                  <dt className="text-fg-muted">Calls built</dt>
                  <dd className="font-mono text-xs leading-6 break-words">
                    {CALLS[standard].join(", ")}
                  </dd>
                </dl>

                <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
                  <SpecLink href={pin.url}>Pinned revision</SpecLink>
                  <SpecLink href={`${REPO}/blob/main/specs/${file}`}>
                    Snapshot in this repo
                  </SpecLink>
                  <SpecLink
                    href={`https://github.com/ethereum/ERCs/blob/master/ERCS/${file}`}
                  >
                    Latest draft
                  </SpecLink>
                </ul>
              </Card>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function SpecLink({ href, children }: { href: string; children: string }) {
  return (
    <li>
      <a
        href={href}
        target="_blank"
        rel="noreferrer"
        className="inline-flex min-h-6 items-center gap-1 text-accent underline underline-offset-2"
      >
        {children}
        <ExternalLink aria-hidden size={13} />
        <span className="sr-only">(opens in a new tab)</span>
      </a>
    </li>
  );
}

/** "2026-01-16" -> "16 Jan 2026", the same in every browser and locale. */
function formatDate(isoDate: string): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  const months = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
  return `${day} ${months[month! - 1]} ${year}`;
}
