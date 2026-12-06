// TEMPORARY: stands in for a screen until its phase builds the real thing.

type ScreenPlaceholderProps = {
  title: string;
  purpose: string;
  planned: string[];
};

export function ScreenPlaceholder({
  title,
  purpose,
  planned,
}: ScreenPlaceholderProps) {
  return (
    <section className="max-w-2xl space-y-3">
      {/* tabIndex={-1}: focusable by script after navigation, not by Tab. */}
      <h1 tabIndex={-1} className="text-2xl font-semibold">
        {title}
      </h1>
      <p className="text-fg-muted">{purpose}</p>
      <ul className="list-disc space-y-1 pl-5 text-sm">
        {planned.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </section>
  );
}
