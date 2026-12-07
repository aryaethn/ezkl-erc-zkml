import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import {
  ARTIFACT_ROLES,
  roleForFileName,
  type ArtifactRole,
} from "../intake/artifactRoles";
import { DropZone } from "../intake/DropZone";
import { readArtifacts, type RequiredFiles } from "../intake/readArtifacts";
import { useWorkbench } from "../workbench/workbenchContext";
import { ArrowRight, FileJson, Columns4, Upload } from "lucide-react";
import { Button } from "../../shared/ui/Button";
import { buttonClass } from "../../shared/ui/buttonStyles";
import { Card } from "../../shared/ui/Card";
import { StatusBadge } from "../../shared/ui/StatusBadge";

const size = (file: File) =>
  file.size > 1024 * 1024
    ? `${(file.size / 1024 / 1024).toFixed(1)} MB`
    : `${Math.ceil(file.size / 1024)} KB`;

const STEPS = [
  {
    icon: Upload,
    title: "Load a proof",
    text: "Drop your EZKL files or open the bundled example. EZKL's own verifier checks the proof in a background thread.",
  },
  {
    icon: Columns4,
    title: "See it in four standards",
    text: "Every call ABI-encoded, every hash derived, every disagreement shown with spec quotes. Edit a value and all four update.",
  },
  {
    icon: FileJson,
    title: "Export vectors",
    text: "Download a conformance pack of valid and invalid cases with expected outputs, to test other implementations against.",
  },
];

export function HomeScreen() {
  const { dispatch } = useWorkbench();
  const navigate = useNavigate();
  const [assigned, setAssigned] = useState<Partial<Record<ArtifactRole, File>>>(
    {},
  );
  const [unrecognised, setUnrecognised] = useState<File[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  function addFiles(files: File[]) {
    setError(null);
    const known: Partial<Record<ArtifactRole, File>> = {};
    const unknown: File[] = [];
    for (const file of files) {
      const role = roleForFileName(file.name);
      if (role) known[role] = file;
      else unknown.push(file);
    }
    setAssigned((current) => ({ ...current, ...known }));
    setUnrecognised((current) => [...current, ...unknown]);
  }

  function assign(file: File, role: ArtifactRole) {
    setAssigned((current) => ({ ...current, [role]: file }));
    setUnrecognised((current) => current.filter((f) => f !== file));
  }

  const missing = ARTIFACT_ROLES.filter((r) => r.required && !assigned[r.role]);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const result = await readArtifacts(assigned as RequiredFiles);
      dispatch({ type: "artifactsLoaded", ...result });
      await navigate({ to: "/workbench" });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }

  async function loadExample() {
    dispatch({ type: "exampleLoaded" });
    await navigate({ to: "/workbench" });
  }

  return (
    <div className="mx-auto max-w-5xl space-y-12 py-6">
      {/* Introduction: what this is, in one heading and one paragraph. */}
      <section className="space-y-4">
        <p className="font-mono text-xs tracking-wide text-accent uppercase">
          Verifiable inference interop kit
        </p>
        <h1
          tabIndex={-1}
          className="max-w-3xl text-3xl font-semibold tracking-tight sm:text-4xl"
        >
          Check one zkML proof against four ERCs
        </h1>
        <p className="max-w-2xl text-lg text-fg-muted">
          See exactly what an EZKL proof becomes in ERC-7992, ERC-8274, ERC-8004
          and ERC-8183: the calldata, the hashes, and every place the standards
          disagree. Everything runs in your browser; your files are never
          uploaded.
        </p>
        <div className="flex flex-wrap items-center gap-3 pt-2">
          <Button variant="primary" onClick={loadExample}>
            Open the bundled example
            <ArrowRight aria-hidden size={16} />
          </Button>
          {/* A link, not a button: it moves you to another place on the page. */}
          <a href="#your-files" className={buttonClass("secondary")}>
            <Upload aria-hidden size={16} />
            Use your own proof
          </a>
        </div>
      </section>

      {/* How it works: an ordered list, because the steps have an order. */}
      <section aria-labelledby="how-heading" className="space-y-4">
        <h2 id="how-heading" className="text-lg font-semibold">
          How it works
        </h2>
        <ol className="grid gap-4 md:grid-cols-3">
          {STEPS.map((step, index) => (
            <li key={step.title}>
              <Card className="h-full space-y-2 p-4">
                <div className="flex items-center gap-2">
                  <span
                    aria-hidden
                    className="grid size-7 place-items-center rounded-full bg-accent/10 font-mono text-sm font-semibold text-accent"
                  >
                    {index + 1}
                  </span>
                  <step.icon aria-hidden size={18} className="text-fg-muted" />
                </div>
                <h3 className="font-semibold">{step.title}</h3>
                <p className="text-sm text-fg-muted">{step.text}</p>
              </Card>
            </li>
          ))}
        </ol>
      </section>

      <Card
        as="section"
        aria-labelledby="your-files-heading"
        className="scroll-mt-4 space-y-4 p-6"
        id="your-files"
      >
        <div className="space-y-1">
          <h2 id="your-files-heading" className="text-lg font-semibold">
            Your proof
          </h2>
          <p className="text-sm text-fg-muted">
            Drop the files EZKL wrote. The four required ones are enough to
            verify; the model and compiled circuit add their hashes.
          </p>
        </div>
        <DropZone onFiles={addFiles} />

        {/* The checklist: what is here, what is missing, and why each file matters. */}
        <ul className="space-y-1 text-sm">
          {ARTIFACT_ROLES.map((r) => {
            const file = assigned[r.role];
            return (
              <li key={r.role} className="flex flex-wrap gap-x-2">
                <StatusBadge
                  status={file ? "pass" : r.required ? "fail" : "info"}
                >
                  {file ? "OK" : r.required ? "MISSING" : "OPTIONAL"}
                </StatusBadge>
                <span className="font-mono">{r.fileName}</span>
                <span className="text-fg-muted">
                  {file ? `${file.name}, ${size(file)}` : r.purpose}
                </span>
              </li>
            );
          })}
        </ul>

        {unrecognised.length > 0 && (
          <div className="space-y-2">
            <p className="text-sm">
              These names are not EZKL defaults. Which file is each one?
            </p>
            {unrecognised.map((file) => (
              <label
                key={file.name}
                className="flex items-center gap-2 text-sm"
              >
                <span className="font-mono">{file.name}</span>
                <select
                  defaultValue=""
                  onChange={(event) =>
                    assign(file, event.target.value as ArtifactRole)
                  }
                  className="rounded-md border border-line bg-surface px-2 py-1"
                >
                  <option value="" disabled>
                    Choose…
                  </option>
                  {ARTIFACT_ROLES.map((r) => (
                    <option key={r.role} value={r.role}>
                      {r.fileName}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <Button
            variant="primary"
            onClick={load}
            disabled={missing.length > 0 || loading}
          >
            {loading ? "Reading files…" : "Load into the Workbench"}
          </Button>
          {missing.length > 0 && (
            <span className="text-sm text-fg-muted">
              Still needed: {missing.map((r) => r.fileName).join(", ")}
            </span>
          )}
        </div>
        {error && (
          <p role="alert" className="text-sm text-fail">
            Could not load these files: {error}
          </p>
        )}
      </Card>
    </div>
  );
}
