import { ThemeToggle } from "./theme/ThemeToggle";

// TEMPORARY (Phase 1, step 1): a preview of the design tokens.
// Replaced by the real app shell in step 2.

// Class names are written out in full on purpose. Tailwind finds classes by
// scanning source text, so `bg-${name}` would never be generated.
const SWATCHES = [
  { token: "surface", className: "bg-surface" },
  { token: "surface-raised", className: "bg-surface-raised" },
  { token: "surface-sunken", className: "bg-surface-sunken" },
  { token: "fg", className: "bg-fg" },
  { token: "fg-muted", className: "bg-fg-muted" },
  { token: "line", className: "bg-line" },
  { token: "accent", className: "bg-accent" },
  { token: "pass", className: "bg-pass" },
  { token: "fail", className: "bg-fail" },
  { token: "warn", className: "bg-warn" },
];

function App() {
  return (
    <main className="mx-auto max-w-4xl space-y-10 p-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-semibold">ezkl-erc-zkml</h1>
        <ThemeToggle />
      </header>

      <section aria-labelledby="colours" className="space-y-4">
        <h2 id="colours" className="text-xl font-semibold">
          Colour tokens
        </h2>
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-5">
          {SWATCHES.map((s) => (
            <li key={s.token} className="space-y-1">
              <div
                className={`h-14 rounded-lg border border-line ${s.className}`}
              />
              <code className="font-mono text-xs text-fg-muted">{s.token}</code>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="type" className="space-y-4">
        <h2 id="type" className="text-xl font-semibold">
          Type and status
        </h2>
        <div className="space-y-3 rounded-xl border border-line bg-surface-raised p-6">
          <p>
            IBM Plex Sans for text.{" "}
            <span className="text-fg-muted">
              Muted text for secondary details.
            </span>{" "}
            <a href="#" className="text-accent underline underline-offset-2">
              An accent link
            </a>
            .
          </p>
          <pre className="overflow-x-auto rounded-lg bg-surface-sunken p-4 font-mono text-sm">
            vkHash
            0x3f9a1c0b7e2d4f6a8b0c1d2e3f405162738495a6b7c8d9e0f1a2b3c4d5e6f708
            {"\n"}
            0O 1lI | 5S 8B | rn m
          </pre>
          <div className="flex flex-wrap gap-2 text-sm">
            <span className="rounded-full border border-pass px-2.5 py-0.5 text-pass">
              verified
            </span>
            <span className="rounded-full border border-fail px-2.5 py-0.5 text-fail">
              rejected
            </span>
            <span className="rounded-full border border-warn px-2.5 py-0.5 text-warn">
              mapping issue
            </span>
            <button className="rounded-md bg-accent px-3 py-1 text-on-accent">
              Primary action
            </button>
          </div>
        </div>
      </section>
    </main>
  );
}

export default App;
