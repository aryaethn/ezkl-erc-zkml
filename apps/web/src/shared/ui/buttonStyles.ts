// One definition of what a button looks like (decision B3). Before this, the
// app had 12 buttons with 7 slightly different class lists for what are
// really 3 kinds of button. Kept in a .ts file (not the component file) so a
// router <Link> can be styled as a button too.

export type ButtonVariant = "primary" | "secondary" | "quiet";
export type ButtonSize = "sm" | "md";

const base =
  "inline-flex items-center justify-center gap-1.5 rounded-lg font-medium whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:opacity-50";

const sizes: Record<ButtonSize, string> = {
  md: "px-3 py-1.5 text-sm",
  sm: "min-h-6 px-2 py-0.5 text-xs", // min-h-6 = 24 px: WCAG 2.5.8 target size
};

const variants: Record<ButtonVariant, string> = {
  /** The one main action of a screen or section. */
  primary: "bg-accent text-on-accent hover:bg-accent/90",
  /** Other actions. */
  secondary:
    "border border-line bg-surface-raised text-fg shadow-xs hover:bg-surface-sunken",
  /** Small, frequent, low-stakes actions (Copy, Reset choices). */
  quiet: "text-fg-muted hover:bg-surface-sunken hover:text-fg",
};

export function buttonClass(
  variant: ButtonVariant = "secondary",
  size: ButtonSize = "md",
): string {
  return `${base} ${sizes[size]} ${variants[variant]}`;
}
