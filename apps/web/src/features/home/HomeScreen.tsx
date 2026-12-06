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

const size = (file: File) =>
  file.size > 1024 * 1024
    ? `${(file.size / 1024 / 1024).toFixed(1)} MB`
    : `${Math.ceil(file.size / 1024)} KB`;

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
    <div className="max-w-3xl space-y-6">
      <section className="space-y-2">
        <h1 tabIndex={-1} className="text-2xl font-semibold">
          Home
        </h1>
        <p className="text-fg-muted">
          Check one EZKL proof against ERC-7992, ERC-8274, ERC-8004 and
          ERC-8183. Your files are read in this browser and never uploaded.
        </p>
        <button
          type="button"
          onClick={loadExample}
          className="rounded-md border border-line px-3 py-1 text-sm hover:bg-surface-sunken"
        >
          Open the bundled example
        </button>
      </section>

      <section aria-labelledby="your-files" className="space-y-4">
        <h2 id="your-files" className="text-lg font-semibold">
          Your proof
        </h2>
        <DropZone onFiles={addFiles} />

        {/* The checklist: what is here, what is missing, and why each file matters. */}
        <ul className="space-y-1 text-sm">
          {ARTIFACT_ROLES.map((r) => {
            const file = assigned[r.role];
            return (
              <li key={r.role} className="flex flex-wrap gap-x-2">
                <span
                  className={`font-mono font-semibold ${file ? "text-pass" : r.required ? "text-fail" : "text-fg-muted"}`}
                >
                  {file ? "OK" : r.required ? "MISSING" : "OPTIONAL"}
                </span>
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
          <button
            type="button"
            onClick={load}
            disabled={missing.length > 0 || loading}
            className="rounded-md bg-accent px-3 py-1 text-sm text-on-accent disabled:opacity-50"
          >
            {loading ? "Reading files…" : "Load into the Workbench"}
          </button>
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
      </section>
    </div>
  );
}
