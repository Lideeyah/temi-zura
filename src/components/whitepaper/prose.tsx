import type { ReactNode } from "react";

/** A numbered section: the index sits on the title's baseline. */
export function Section({ index, title, children, id }: { index: number; title: string; children: ReactNode; id?: string }) {
  return (
    <section id={id} className="scroll-mt-20 border-t border-hairline pt-8">
      <h2 className="flex items-baseline gap-3 text-[22px] leading-[1.18] font-semibold tracking-[-0.03em] sm:text-[26px]">
        <span className="tabular text-[13px] font-normal text-slate-soft">{String(index).padStart(2, "0")}</span>
        {title}
      </h2>
      <div className="mt-4 max-w-[70ch] space-y-4">{children}</div>
    </section>
  );
}

export function P({ children }: { children: ReactNode }) {
  return <p className="text-[14px] leading-[1.72] text-slate-strong sm:text-[14.5px]">{children}</p>;
}

export function H3({ children }: { children: ReactNode }) {
  return <h3 className="pt-2 text-[15px] font-semibold tracking-[-0.02em] text-ink">{children}</h3>;
}

/** Scrolls on its own, so a long formula never scrolls the page sideways. */
export function Code({ children }: { children: ReactNode }) {
  return (
    <pre className="tabular overflow-x-auto rounded-control border border-hairline bg-paper-raised px-4 py-3 text-[12px] leading-relaxed text-ink">
      {children}
    </pre>
  );
}
