import type { ComponentProps } from "react";
import {
  buttonClass,
  type ButtonSize,
  type ButtonVariant,
} from "./buttonStyles";

type ButtonProps = ComponentProps<"button"> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
};

// ComponentProps<"button">: every prop a real <button> accepts (onClick,
// disabled, aria-*, ...), so Button works anywhere a <button> would.
export function Button({
  variant = "secondary",
  size = "md",
  className,
  type = "button", // not "submit": a button inside a <form> must not submit it
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`${buttonClass(variant, size)} ${className ?? ""}`}
      {...rest}
    />
  );
}
