// Non-component helpers live apart from components, so Fast Refresh can
// hot-swap the component files.

/** The aria-describedby value for an input inside a FieldFrame. */
export function describedBy(ids: {
  hintId?: string;
  errorId?: string;
  hasHint: boolean;
  hasError: boolean;
}) {
  const parts = [ids.hasHint && ids.hintId, ids.hasError && ids.errorId].filter(
    Boolean,
  );
  return parts.length ? parts.join(" ") : undefined;
}

export const inputClassName =
  "w-full rounded-md border border-line bg-surface px-2 py-1 text-sm aria-invalid:border-fail focus-visible:outline-2 focus-visible:outline-accent";
