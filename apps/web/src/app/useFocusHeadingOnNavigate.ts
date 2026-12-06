import { useRouter } from "@tanstack/react-router";
import { useEffect } from "react";

// After a client-side navigation, move keyboard focus to the new screen's <h1>.
//
// A full page load resets focus and screen readers announce the new page.
// Client-side navigation does neither: focus stays on the clicked link and
// nothing is announced. Focusing the heading fixes both: the screen reader
// reads it, and the next Tab continues from the top of the new screen.
//
// Every screen's <h1> needs tabIndex={-1}: focusable by script, but not added
// to the Tab order.
export function useFocusHeadingOnNavigate() {
  const router = useRouter();

  useEffect(
    () =>
      // subscribe() returns an unsubscribe function; returning it from the
      // effect makes React call it on cleanup.
      router.subscribe("onRendered", (event) => {
        // No fromLocation = first page load: leave focus where the browser put it.
        if (!event.fromLocation || !event.pathChanged) return;
        document.querySelector<HTMLElement>("main h1")?.focus();
      }),
    [router],
  );
}
