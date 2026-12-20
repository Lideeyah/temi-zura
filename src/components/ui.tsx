import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { formatMoney, type MoneyFormatOptions } from "@/lib/format";

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

export function Card({ className, ...props }: ComponentProps<"section">) {
  return (
    <section
      className={cx("rounded-card border border-hairline bg-surface shadow-paper", className)}
      {...props}
    />
  );
}

export function CardHeader({
  label,
  title,
  aside,
  className,
}: {
  label?: ReactNode;
  title?: ReactNode;
  aside?: ReactNode;
  className?: string;
}) {
  return (
    <header className={cx("flex items-start justify-between gap-4 border-b border-hairline px-5 py-4", className)}>
      <div className="min-w-0">
        {label ? <p className="label">{label}</p> : null}
        {title ? <h2 className="mt-1 text-[15px] font-semibold tracking-tight text-ink">{title}</h2> : null}
      </div>
      {aside ? <div className="shrink-0">{aside}</div> : null}
    </header>
  );
}

/** Every money figure on screen renders through this, which renders through formatMoney. */
export function Money({
  kobo,
  className,
  testId,
  ...options
}: { kobo: number; className?: string; testId?: string } & MoneyFormatOptions) {
  return (
    <span className={cx("num", className)} data-testid={testId}>
      {formatMoney(kobo, options)}
    </span>
  );
}

export type Tone = "ink" | "moss" | "ochre" | "rust" | "steel" | "muted";

const toneText: Record<Tone, string> = {
  ink: "text-ink",
  moss: "text-moss",
  ochre: "text-ochre",
  rust: "text-rust",
  steel: "text-steel",
  muted: "text-muted",
};

const toneBorder: Record<Tone, string> = {
  ink: "border-ink/25 bg-ink/[0.04]",
  moss: "border-moss/30 bg-moss/[0.07]",
  ochre: "border-ochre/35 bg-ochre/[0.08]",
  rust: "border-rust/30 bg-rust/[0.07]",
  steel: "border-steel/30 bg-steel/[0.07]",
  muted: "border-hairline bg-paper",
};

export function Badge({ tone = "muted", children, className, ...props }: { tone?: Tone } & ComponentProps<"span">) {
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium leading-4 tracking-wide",
        toneBorder[tone],
        toneText[tone],
        className,
      )}
      {...props}
    >
      {children}
    </span>
  );
}

/** Ochre label on every surface that shows a Paystack account number. */
export function SandboxLabel({ className }: { className?: string }) {
  return (
    <Badge tone="ochre" className={className}>
      Sandbox · Paystack test mode · no real money
    </Badge>
  );
}

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";

const buttonVariant: Record<ButtonVariant, string> = {
  primary: "bg-ink text-surface hover:bg-ink/90 border border-ink",
  secondary: "bg-surface text-ink border border-hairline hover:border-ink/40",
  ghost: "text-ink hover:bg-ink/[0.05] border border-transparent",
  danger: "bg-surface text-rust border border-rust/40 hover:bg-rust/[0.06]",
};

const buttonBase =
  "inline-flex min-h-10 items-center justify-center gap-2 rounded-control px-4 text-sm font-medium transition-[background-color,border-color,color,opacity] duration-150 ease-paper disabled:cursor-not-allowed disabled:opacity-45";

export function Button({
  variant = "primary",
  className,
  type = "button",
  ...props
}: { variant?: ButtonVariant } & ComponentProps<"button">) {
  return <button type={type} className={cx(buttonBase, buttonVariant[variant], className)} {...props} />;
}

export function ButtonLink({
  variant = "primary",
  className,
  ...props
}: { variant?: ButtonVariant } & ComponentProps<typeof Link>) {
  return <Link className={cx(buttonBase, buttonVariant[variant], className)} {...props} />;
}

export function Stat({
  label,
  children,
  hint,
  className,
}: {
  label: ReactNode;
  children: ReactNode;
  hint?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cx("min-w-0", className)}>
      <p className="label">{label}</p>
      <div className="mt-1 text-lg font-medium text-ink">{children}</div>
      {hint ? <p className="mt-0.5 text-xs text-muted">{hint}</p> : null}
    </div>
  );
}

export function Row({ label, children, className }: { label: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={cx("flex items-baseline justify-between gap-4 py-2 text-sm", className)}>
      <span className="text-muted">{label}</span>
      <span className="text-right text-ink">{children}</span>
    </div>
  );
}
