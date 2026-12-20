"use client";

/**
 * The entire control vocabulary of Tèmi. Nothing outside this file invents a
 * control: Button, Badge, StatusDot, Notice, Modal, Tabs, Field with TextInput,
 * and MetricRow. Card and Money are the two containers that hold them.
 */

import { useEffect, useId, useRef, type ComponentProps, type ReactNode } from "react";
import Link from "next/link";
import { Loader2, X } from "lucide-react";
import { formatMoney, type MoneyFormatOptions } from "@/lib/format";

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

export const ICON = { strokeWidth: 1.75, size: 14 } as const;

export type Tone = "neutral" | "moss" | "ochre" | "rust" | "steel";

/** The accent triple: text at full value, a 0.28 border, a 0.07 fill. */
const TONE: Record<Tone, { text: string; border: string; fill: string; solid: string; tint: string }> = {
  neutral: { text: "text-slate-strong", border: "border-hairline-strong", fill: "bg-paper-raised", solid: "bg-slate-soft", tint: "bg-ink/[0.04]" },
  moss: { text: "text-moss", border: "border-moss/28", fill: "bg-moss/7", solid: "bg-moss", tint: "bg-moss/6" },
  ochre: { text: "text-ochre", border: "border-ochre/28", fill: "bg-ochre/7", solid: "bg-ochre", tint: "bg-ochre/6" },
  rust: { text: "text-rust", border: "border-rust/28", fill: "bg-rust/7", solid: "bg-rust", tint: "bg-rust/6" },
  steel: { text: "text-steel", border: "border-steel/28", fill: "bg-steel/7", solid: "bg-steel", tint: "bg-steel/6" },
};

const LEFT_BORDER: Record<Tone, string> = {
  neutral: "border-l-slate-soft",
  moss: "border-l-moss",
  ochre: "border-l-ochre",
  rust: "border-l-rust",
  steel: "border-l-steel",
};

/* ---------------------------------------------------------------- Card */

export function Card({ className, ...props }: ComponentProps<"section">) {
  return <section className={cx("rounded-card border border-hairline bg-card", className)} {...props} />;
}

/* --------------------------------------------------------------- Money */

/** Every money figure on screen renders through this, which renders through formatMoney. */
export function Money({
  kobo,
  className,
  testId,
  ...options
}: { kobo: number; className?: string; testId?: string } & MoneyFormatOptions) {
  return (
    <span className={cx("tabular", className)} data-testid={testId}>
      {formatMoney(kobo, options)}
    </span>
  );
}

/* -------------------------------------------------------------- Button */

export type ButtonVariant = "solid" | "outline" | "ghost" | "alert";

const BUTTON: Record<ButtonVariant, string> = {
  solid: "bg-ink text-paper border border-ink hover:bg-ink/90",
  outline: "bg-transparent text-ink border border-hairline-strong hover:bg-ink/[0.04]",
  ghost: "bg-transparent text-ink border border-transparent hover:bg-ink/[0.05]",
  alert: "bg-rust text-white border border-rust hover:bg-rust/90",
};

const BUTTON_BASE =
  "focus-ring inline-flex min-h-10 items-center justify-center gap-2 rounded-control px-4 py-2.5 text-[13px] font-medium tracking-[-0.01em] transition-[background-color,color,transform] duration-150 active:translate-y-px disabled:cursor-not-allowed disabled:opacity-45 disabled:active:translate-y-0";

export function Button({
  variant = "solid",
  block,
  loading,
  disabledReason,
  className,
  children,
  type = "button",
  disabled,
  ...props
}: {
  variant?: ButtonVariant;
  block?: boolean;
  loading?: boolean;
  /** A disabled primary action states its reason underneath. */
  disabledReason?: ReactNode;
} & ComponentProps<"button">) {
  const button = (
    <button
      type={type}
      disabled={disabled || loading}
      className={cx(BUTTON_BASE, BUTTON[variant], block && "w-full", className)}
      {...props}
    >
      {loading ? <Loader2 {...ICON} className="animate-spin" aria-hidden /> : null}
      {children}
    </button>
  );
  if (!disabledReason) return button;
  return (
    <div className={cx(block && "w-full")}>
      {button}
      {disabled ? <p className="mt-1.5 text-[11px] leading-snug text-slate-strong">{disabledReason}</p> : null}
    </div>
  );
}

export function ButtonLink({
  variant = "solid",
  block,
  className,
  ...props
}: { variant?: ButtonVariant; block?: boolean } & ComponentProps<typeof Link>) {
  return <Link className={cx(BUTTON_BASE, BUTTON[variant], block && "w-full", className)} {...props} />;
}

/* -------------------------------------------------------- Badge · Dot */

export function Badge({ tone = "neutral", className, children, ...props }: { tone?: Tone } & ComponentProps<"span">) {
  const t = TONE[tone];
  return (
    <span
      className={cx(
        "tabular inline-flex items-center gap-1 rounded-chip border px-1.5 py-[2px] text-[10px] leading-[14px] font-medium tracking-[0.06em] uppercase",
        t.text,
        t.border,
        t.fill,
        className,
      )}
      {...props}
    >
      {children}
    </span>
  );
}

export function StatusDot({ tone = "neutral", className }: { tone?: Tone; className?: string }) {
  return <span className={cx("inline-block size-1.5 shrink-0 rounded-dot", TONE[tone].solid, className)} aria-hidden />;
}

/* -------------------------------------------------------------- Notice */

/** How the app says anything consequential: a refusal, a disclosure, a confirmation, a reason. */
export function Notice({
  tone = "neutral",
  icon,
  title,
  children,
  className,
  ...props
}: { tone?: Tone; icon?: ReactNode; title: ReactNode } & Omit<ComponentProps<"div">, "title">) {
  return (
    <div className={cx("enter rounded-r-control border-l-2 px-3.5 py-3", LEFT_BORDER[tone], TONE[tone].tint, className)} {...props}>
      <div className={cx("flex items-start gap-2", TONE[tone].text)}>
        {icon ? <span className="mt-[1px] shrink-0">{icon}</span> : null}
        <p className="tabular text-[12px] leading-snug font-medium break-words">{title}</p>
      </div>
      {children ? <div className="mt-1.5 text-[11.5px] leading-snug text-slate-strong">{children}</div> : null}
    </div>
  );
}

/* --------------------------------------------------------------- Modal */

export function Modal({
  open,
  onClose,
  eyebrow,
  title,
  dismissable = true,
  size = "md",
  children,
  testId,
}: {
  open: boolean;
  onClose: () => void;
  eyebrow: string;
  title: string;
  dismissable?: boolean;
  size?: "md" | "lg" | "xl";
  children: ReactNode;
  testId?: string;
}) {
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    panel.current?.focus();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && dismissable) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      previous?.focus?.();
    };
  }, [open, dismissable, onClose]);

  if (!open) return null;
  const width = { md: "sm:max-w-md", lg: "sm:max-w-lg", xl: "sm:max-w-3xl" }[size];

  return (
    <div className="fade-in fixed inset-0 z-50 flex items-end justify-center bg-scrim sm:items-center sm:p-6" onMouseDown={(e) => {
      if (e.target === e.currentTarget && dismissable) onClose();
    }}>
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        data-testid={testId}
        className={cx(
          "sheet-in flex max-h-[94dvh] w-full flex-col overflow-hidden rounded-t-[10px] border border-hairline bg-card outline-none sm:rounded-card",
          width,
        )}
      >
        <header className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-hairline bg-card px-5 py-4">
          <div className="min-w-0">
            <p className="eyebrow">{eyebrow}</p>
            <h2 className="mt-1 text-[16px] font-semibold tracking-[-0.02em]">{title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={!dismissable}
            aria-label="Close"
            className="focus-ring -mr-2 inline-flex size-10 shrink-0 items-center justify-center rounded-control text-slate-strong transition-colors duration-150 hover:bg-ink/[0.05] disabled:opacity-45"
          >
            <X {...ICON} aria-hidden />
          </button>
        </header>
        <div className="overflow-y-auto px-5 py-5">{children}</div>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- Tabs */

export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
  label,
}: {
  tabs: readonly { id: T; label: string; hint?: string; testId?: string }[];
  value: T;
  onChange: (id: T) => void;
  label: string;
}) {
  return (
    <div role="tablist" aria-label={label} className="flex border-b border-hairline">
      {tabs.map((tab) => {
        const selected = tab.id === value;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(tab.id)}
            data-testid={tab.testId}
            className={cx(
              "focus-ring relative min-h-10 flex-1 px-3 py-2.5 text-left transition-colors duration-150",
              selected ? "text-ink" : "text-slate-soft hover:text-slate-strong",
            )}
          >
            <span className="block text-[12.5px] font-medium">{tab.label}</span>
            {tab.hint ? <span className="mt-0.5 block text-[11px] leading-snug text-slate-soft">{tab.hint}</span> : null}
            {selected ? <span className="draw absolute inset-x-0 -bottom-px h-[2px] bg-ink [--i:-2]" aria-hidden /> : null}
          </button>
        );
      })}
    </div>
  );
}

/* ---------------------------------------------------- Field · TextInput */

export function Field({
  label,
  hint,
  suffix,
  error,
  children,
  className,
}: {
  label: string;
  hint?: ReactNode;
  suffix?: ReactNode;
  error?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={cx("block", className)}>
      <span className="flex items-baseline justify-between gap-3">
        <span className="eyebrow">{label}</span>
        {suffix ? <span className="tabular text-[11px] text-slate-soft">{suffix}</span> : null}
      </span>
      <span className="mt-1.5 block">{children}</span>
      {error ? (
        <span className="tabular mt-1.5 block text-[11px] leading-snug text-rust" role="alert">
          {error}
        </span>
      ) : hint ? (
        <span className="mt-1.5 block text-[11px] leading-snug text-slate-strong">{hint}</span>
      ) : null}
    </label>
  );
}

const INPUT =
  "focus-ring tabular w-full rounded-control border border-hairline-strong bg-paper-raised px-3 py-2.5 text-[13px] text-ink placeholder:text-slate-soft disabled:opacity-45";

export function TextInput({ className, ...props }: ComponentProps<"input">) {
  return <input className={cx(INPUT, "min-h-10", className)} {...props} />;
}

export function Select({ className, children, ...props }: ComponentProps<"select">) {
  return (
    <select className={cx(INPUT, "min-h-10 appearance-auto font-sans", className)} {...props}>
      {children}
    </select>
  );
}

/* ----------------------------------------------------------- MetricRow */

/** The workhorse. Every receipt, quote and breakdown is a stack of these. */
export function MetricRow({
  label,
  value,
  tone,
  title,
  testId,
  strong,
}: {
  label: ReactNode;
  value: ReactNode;
  tone?: Tone;
  title?: string;
  testId?: string;
  strong?: boolean;
}) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-[5px]">
      <span className="text-[11px] leading-snug text-slate-soft">{label}</span>
      <span
        className={cx("tabular text-right text-[11px] leading-snug", tone ? TONE[tone].text : "text-ink", strong && "font-semibold")}
        title={title}
        data-testid={testId}
      >
        {value}
      </span>
    </div>
  );
}

/** A segmented control: ink fill on the selected option. Two options never get a dropdown. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  testId,
  stretch,
}: {
  options: readonly { id: T; label: string; testId?: string }[];
  value: T | null;
  onChange: (id: T) => void;
  label: string;
  testId?: string;
  /** Fill the row, options sharing it equally. */
  stretch?: boolean;
}) {
  const id = useId();
  return (
    <div
      role="radiogroup"
      aria-label={label}
      id={id}
      data-testid={testId}
      className={cx("rounded-control border border-hairline-strong bg-card p-[2px]", stretch ? "flex w-full" : "inline-flex")}
    >
      {options.map((o) => {
        const selected = o.id === value;
        return (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(o.id)}
            data-testid={o.testId}
            className={cx(
              "focus-ring min-h-9 rounded-chip px-3 text-[12.5px] whitespace-nowrap transition-colors duration-200",
              stretch && "flex-1",
              selected ? "bg-ink text-paper" : "text-slate-strong hover:bg-ink/[0.04]",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
