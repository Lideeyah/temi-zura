"use client";

import { formatMoney, formatTimestamp } from "@/lib/format";
import { shortHash } from "@/lib/hashing";
import type { LedgerEntry } from "@/lib/demo/seed";
import { Badge, Card, cx, StatusDot, type Tone } from "../ui/primitives";

const KIND_TONE: Record<LedgerEntry["kind"], Tone> = {
  deposit: "neutral",
  registration: "steel",
  sweep: "steel",
  settlement: "moss",
  withdrawal: "neutral",
};

function toneFor(entry: LedgerEntry): Tone {
  if (entry.status === "refused") return "rust";
  if (entry.status === "pending") return "ochre";
  return KIND_TONE[entry.kind];
}

function Delta({ value, tone }: { value?: number; tone?: string }) {
  if (value === undefined || value === 0) return <span className="text-slate-soft">—</span>;
  return <span className={cx(value < 0 ? "text-slate-strong" : tone)}>{formatMoney(value, { signed: true })}</span>;
}

export function Ledger({ entries }: { entries: LedgerEntry[] }) {
  return (
    <Card>
      <header className="flex items-baseline justify-between gap-4 px-5 pt-5 sm:px-7 sm:pt-7">
        <div>
          <p className="eyebrow">Ledger</p>
          <h2 className="mt-1 text-[15px] font-semibold tracking-[-0.02em]">Every movement, timestamped</h2>
        </div>
        <span className="tabular text-[11px] text-slate-soft">{entries.length} rows</span>
      </header>
      {entries.length === 0 ? (
        <div className="ruled m-5 rounded-control border border-hairline px-4 py-10 text-center sm:m-7">
          <p className="text-[13px] text-slate-strong">No movements yet. Fund the reserve to see the first split.</p>
        </div>
      ) : (
        <div className="mt-4 overflow-x-auto border-t border-hairline">
          <table className="w-full min-w-[860px] text-left text-[11.5px]" data-testid="ledger">
            <thead className="border-b border-hairline">
              <tr>
                <th scope="col" className="eyebrow px-5 py-2.5 font-medium sm:pl-7">Time</th>
                <th scope="col" className="eyebrow px-3 py-2.5 font-medium">Event</th>
                <th scope="col" className="eyebrow px-3 py-2.5 text-right font-medium">Amount</th>
                <th scope="col" className="eyebrow px-3 py-2.5 text-right font-medium">Tier 1</th>
                <th scope="col" className="eyebrow px-3 py-2.5 text-right font-medium">Tier 2</th>
                <th scope="col" className="eyebrow px-3 py-2.5 text-right font-medium">Fee</th>
                <th scope="col" className="eyebrow px-5 py-2.5 font-medium sm:pr-7">Reference</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline">
              {entries.map((entry, index) => {
                const tone = toneFor(entry);
                return (
                  <tr
                    key={entry.id}
                    data-testid="ledger-row"
                    data-kind={entry.kind}
                    data-status={entry.status}
                    className="enter align-top"
                    style={{ "--i": Math.min(index, 8) + 5 } as React.CSSProperties}
                  >
                    <td className="tabular px-5 py-2.5 whitespace-nowrap text-slate-strong sm:pl-7">{formatTimestamp(entry.at)}</td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-start gap-2">
                        <StatusDot tone={tone} className="mt-[5px]" />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <span className={cx("text-[12px] font-medium", entry.status === "refused" && "text-rust")}>{entry.title}</span>
                            <Badge tone={tone}>{entry.status === "ok" ? entry.kind : `${entry.kind} · ${entry.status}`}</Badge>
                          </div>
                          {entry.detail ? (
                            <p className={cx("mt-0.5 leading-snug text-slate-strong", entry.status === "refused" && "tabular text-rust")}>{entry.detail}</p>
                          ) : null}
                        </div>
                      </div>
                    </td>
                    <td className="tabular px-3 py-2.5 text-right whitespace-nowrap">
                      {entry.amount !== undefined ? formatMoney(entry.amount) : <span className="text-slate-soft">—</span>}
                    </td>
                    <td className="tabular px-3 py-2.5 text-right whitespace-nowrap">
                      <Delta value={entry.tier1Delta} />
                    </td>
                    <td className="tabular px-3 py-2.5 text-right whitespace-nowrap">
                      <Delta value={entry.tier2Delta} tone="text-moss" />
                    </td>
                    <td className="tabular px-3 py-2.5 text-right whitespace-nowrap" data-testid="ledger-fee">
                      {entry.fee !== undefined ? formatMoney(entry.fee) : <span className="text-slate-soft">—</span>}
                    </td>
                    <td className="tabular px-5 py-2.5 whitespace-nowrap text-slate-strong sm:pr-7" title={entry.hash ?? entry.reference}>
                      {entry.reference ?? (entry.hash ? shortHash(entry.hash, 10, 8) : "—")}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
