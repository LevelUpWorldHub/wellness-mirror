import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="grid size-8 place-items-center rounded-lg bg-teal/15 text-teal" aria-hidden>
        <svg viewBox="0 0 32 32" className="size-5">
          <circle cx="16" cy="16" r="10" fill="none" stroke="currentColor" strokeWidth="1.6" />
          <circle cx="16" cy="16" r="3.2" fill="currentColor" />
        </svg>
      </span>
      <span className={cn("font-semibold tracking-[0.16em] text-teal uppercase", compact ? "text-xs" : "text-xs")}>
        Wellness Mirror
      </span>
    </div>
  );
}

export function buttonClass(variant: "primary" | "ghost" = "primary", className?: string) {
  return cn(
    "inline-flex min-h-12 w-full touch-manipulation items-center justify-center gap-2 rounded-xl px-5 text-base font-semibold transition-transform duration-150 ease-out active:not-disabled:scale-[0.96] disabled:cursor-not-allowed disabled:opacity-40",
    variant === "primary" && "bg-teal text-on-teal hover:bg-teal-dim",
    variant === "ghost" && "border border-border bg-transparent text-muted hover:border-teal hover:text-teal",
    className,
  );
}

export function Button({
  variant = "primary",
  className,
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "ghost" }) {
  return <button type={type} className={buttonClass(variant, className)} {...props} />;
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <section className={cn("relative overflow-hidden rounded-2xl border border-border bg-surface px-5 py-7 sm:px-8", className)}>
      <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-linear-to-r from-transparent via-teal to-transparent" />
      {children}
    </section>
  );
}

export function Eyebrow({ children }: { children: ReactNode }) {
  return <p className="mb-3 text-xs font-semibold tracking-widest text-teal uppercase">{children}</p>;
}

export function Label({ children, htmlFor }: { children: ReactNode; htmlFor?: string }) {
  return (
    <label htmlFor={htmlFor} className="mb-2 block text-sm font-medium text-muted">
      {children}
    </label>
  );
}

const fieldClass =
  "min-h-12 w-full rounded-xl border border-border bg-bg px-3 text-base text-ink outline-none transition-colors focus:border-teal";

export function TextInput(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cn(fieldClass, props.className)} />;
}

export function SelectInput(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={cn(fieldClass, props.className)} />;
}

export function StepRail({ index, total }: { index: number; total: number }) {
  return (
    <div className="mb-6 flex gap-1.5" aria-label={`Step ${index + 1} of ${total}`}>
      {Array.from({ length: total }, (_, i) => (
        <div
          key={i}
          className={cn(
            "h-1 flex-1 rounded-full transition-colors duration-300",
            i < index ? "bg-sage" : i === index ? "bg-teal" : "bg-border",
          )}
        />
      ))}
    </div>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  return <div className="mx-auto flex min-h-dvh w-full max-w-lg flex-col px-4 py-6 sm:py-10">{children}</div>;
}

export function BreathMark() {
  return (
    <div className="wm-breath grid size-28 place-items-center rounded-full border border-teal" aria-hidden>
      <span className="size-16 rounded-full bg-teal/15" />
    </div>
  );
}
