import type { ButtonHTMLAttributes } from "react";

type Variant = "primary" | "secondary" | "ghost" | "danger";

export function Button({
  variant = "primary",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  const base =
    "inline-flex min-h-[48px] items-center justify-center rounded-xl px-5 py-3 text-base font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 disabled:opacity-50";
  const styles: Record<Variant, string> = {
    primary: "bg-teal-700 text-white hover:bg-teal-800",
    secondary: "bg-orange-100 text-orange-900 hover:bg-orange-200",
    ghost: "bg-transparent text-teal-800 hover:bg-teal-50",
    danger: "bg-red-600 text-white hover:bg-red-700",
  };
  return (
    <button className={`${base} ${styles[variant]} ${className}`} {...props} />
  );
}
