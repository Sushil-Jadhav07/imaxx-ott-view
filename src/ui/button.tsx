import { forwardRef, type ButtonHTMLAttributes } from "react";
import { Loader2 } from "lucide-react";
import { cn } from "./cn";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "outline";
export type ButtonSize = "sm" | "md" | "lg";

const base = "inline-flex items-center justify-center gap-2 rounded-md font-semibold whitespace-nowrap select-none transition-colors disabled:opacity-50 disabled:pointer-events-none";
const variants: Record<ButtonVariant, string> = {
  primary: "bg-amber text-[#1a1000] hover:bg-[#ffc464] active:bg-amber-deep",
  secondary: "bg-surface-3 text-text hover:bg-[#223a58] border border-line",
  outline: "border border-white/40 text-text hover:bg-white/10",
  ghost: "text-muted hover:text-text hover:bg-white/8",
  danger: "bg-bad/15 text-bad border border-bad/40 hover:bg-bad/25",
};
const sizes: Record<ButtonSize, string> = { sm: "h-8 px-3 text-[13px]", md: "h-10 px-4 text-sm", lg: "h-12 px-6 text-base" };

/** Class string so links (next/link) can look like buttons. */
export const buttonClass = (variant: ButtonVariant = "primary", size: ButtonSize = "md", extra?: string) => cn(base, variants[variant], sizes[size], extra);

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> { variant?: ButtonVariant; size?: ButtonSize; loading?: boolean }
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button({ variant = "primary", size = "md", loading, className, children, disabled, type = "button", ...rest }, ref) {
  return (
    <button ref={ref} type={type} disabled={disabled || loading} aria-busy={loading || undefined} className={cn(buttonClass(variant, size), className)} {...rest}>
      {loading && <Loader2 className="size-4 animate-spin" aria-hidden />}
      {children}
    </button>
  );
});
