import { Link } from "@tanstack/react-router";

// Rendered for any path that matches no route, e.g. /workbnech.
export function NotFoundScreen() {
  return (
    <section className="max-w-2xl space-y-3">
      <title>Not found · ezkl-erc-zkml</title>
      <h1 tabIndex={-1} className="text-2xl font-semibold">
        Page not found
      </h1>
      <p className="text-fg-muted">No screen lives at this address.</p>
      <Link to="/" className="text-accent underline underline-offset-2">
        Go to Home
      </Link>
    </section>
  );
}
