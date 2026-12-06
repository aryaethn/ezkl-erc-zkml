// Spec quotes are Markdown. Show them readably without a Markdown library:
// `code` spans become <code>, and *emphasis* markers are dropped. The words
// stay exactly as in the pinned snapshot.
export function SpecText({ text }: { text: string }) {
  // split() with a capture group keeps the matches: odd indexes are code.
  return text.split(/`([^`]*)`/).map((part, index) =>
    index % 2 === 1 ? (
      <code key={index} className="font-mono">
        {part}
      </code>
    ) : (
      part.replace(/\*/g, "")
    ),
  );
}
