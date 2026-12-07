import type { ComponentProps } from "react";

type CardProps = ComponentProps<"div"> & {
  /** The element to render: a <section> or <article> when it has a heading. */
  as?: "div" | "section" | "article";
};

/**
 * A raised panel: the one container style of the app.
 * `relative` makes it a positioned element, so absolutely positioned content
 * inside (e.g. sr-only text, which uses position: absolute) is placed and
 * clipped by the card. Without it, sr-only text in a scrolling table escaped
 * the card and widened the whole page on phones (found 2026-12-07).
 */
export function Card({ as: Element = "div", className, ...rest }: CardProps) {
  return (
    <Element
      className={`relative rounded-xl border border-line bg-surface-raised p-3 shadow-xs ${className ?? ""}`}
      {...rest}
    />
  );
}
