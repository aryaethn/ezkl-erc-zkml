import type { ComponentProps } from "react";

type CardProps = ComponentProps<"div"> & {
  /** The element to render: a <section> or <article> when it has a heading. */
  as?: "div" | "section" | "article";
};

/** A raised panel: the one container style of the app. */
export function Card({ as: Element = "div", className, ...rest }: CardProps) {
  return (
    <Element
      className={`rounded-xl border border-line bg-surface-raised p-3 shadow-xs ${className ?? ""}`}
      {...rest}
    />
  );
}
