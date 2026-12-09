import type { ButtonHTMLAttributes } from "react";

type Variant = "primary" | "outline" | "text";
type Size = "lg" | "sm";

// Figma "Component 1": Primary, Hover/Pressed, Inactive, Outline, Text link. Large 56px, small 48px.
const base =
  "paysplit-press inline-flex items-center justify-center gap-2 rounded-sm font-medium text-base transition-colors " +
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 " +
  "disabled:cursor-not-allowed";

const variants: Record<Variant, string> = {
  primary:
    "bg-primary-500 text-on-primary hover:bg-primary-600 active:bg-primary-700 disabled:bg-primary-50 disabled:text-primary-500",
  outline: "text-primary-500 hover:bg-primary-50 disabled:opacity-50",
  text: "text-primary-500 hover:underline disabled:opacity-50",
};

const sizes: Record<Size, string> = { lg: "h-14 px-4", sm: "h-12 px-4" };

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size };

export function buttonClass({ variant = "primary", size = "lg" }: { variant?: Variant; size?: Size } = {}) {
  return [base, variants[variant], variant === "text" ? "" : sizes[size]].join(" ");
}

export function Button({
  variant = "primary",
  size = "lg",
  className = "",
  type = "button",
  ...props
}: ButtonProps) {
  return <button type={type} className={`${buttonClass({ variant, size })} ${className}`} {...props} />;
}
