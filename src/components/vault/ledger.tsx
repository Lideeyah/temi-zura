"use client";

import { formatMoney, formatTimestamp } from "@/lib/format";
import { shortHash } from "@/lib/hashing";
import type { LedgerEntry } from "@/lib/demo/seed";
import { Badge, Card, CardHeader, cx, type Tone } from "../ui";

const KIND_TONE: Record<LedgerEntry["kind"], Tone> = {
  deposit: "ink",
  registration: "steel",
  sweep: "steel",
  settlement: "moss",
  withdrawal: "ink",
};

function Delta({ value, tone }: { value?: number; tone?: string }) {
  if (value === undefined || value === 0) return <span className="text-meta">—</span>;
  return <span className={cx(tone, value < 0 && "text-muted")}>{formatMoney(value, { signed: true, decimals: "auto" })}</span>;
}

export function Ledger({ entries }: { entries: LedgerEntry[] }) {
  return (
    <Card>
      <CardHeader label="Ledger" title="Every movement, timestamped" aside={<span className="num text-xs text-muted">{entries.length} rows</span>} />
      {entries.length === 0 ? (
        <p className="px-5 py-10 text-center text-sm text-muted">No movements yet. Fund the reserve to see the first split.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[880px] text-left text-[13px]" data-testid="ledger">
            <thead className="border-b border-hairline">
              <tr className="label">
                <th scope="col" className="px-5 py-2.5 font-medium">Time</th>
                <th scope="col" className="px-3 py-2.5 font-medium">Event</th>
                <th scope="col" className="px-3 py-2.5 text-right font-medium">Amount</th>
                <th scope="col" className="px-3 py-2.5 text-right font-medium">Tier 1</th>
                <th scope="col" className="px-3 py-2.5 text-right font-medium">Tier 2</th>
                <th scope="col" className="px-3 py-2.5 text-right font-medium">Fee</th>
                <th scope="col" className="px-5 py-2.5 font-medium">Reference</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline">
              {entries.map((entry) => (
                <tr key={entry.id} data-testid="ledger-row" data-kind={entry.kind} data-status={entry.status} className="align-top">
                  <td className="num px-5 py-2.5 whitespace-nowrap text-muted">{formatTimestamp(entry.at)}</td>
                  <td className="px-3 py-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={entry.status === "refused" ? "rust" : entry.status === "pending" ? "ochre" : KIND_TONE[entry.kind]}>
                        {entry.kind}
                      </Badge>
                      <span className={cx("font-medium", entry.status === "refused" && "text-rust")}>{entry.title}</span>
                    </div>
                    {entry.detail ? <p className={cx("mt-1 text-xs text-muted", entry.status === "refused" && "num text-rust/90")}>{entry.detail}</p> : null}
                  </td>
                  <td className="num px-3 py-2.5 text-right whitespace-nowrap">
                    {entry.amount !== undefined ? formatMoney(entry.amount) : <span className="text-meta">—</span>}
                  </td>
                  <td className="num px-3 py-2.5 text-right whitespace-nowrap">
                    <Delta value={entry.tier1Delta} />
                  </td>
                  <td className="num px-3 py-2.5 text-right whitespace-nowrap">
                    <Delta value={entry.tier2Delta} tone="text-moss" />
                  </td>
                  <td className="num px-3 py-2.5 text-right whitespace-nowrap" data-testid="ledger-fee">
                    {entry.fee !== undefined ? formatMoney(entry.fee) : <span className="text-meta">—</span>}
                  </td>
                  <td className="num px-5 py-2.5 whitespace-nowrap text-muted" title={entry.hash ?? entry.reference}>
                    {entry.reference ?? (entry.hash ? shortHash(entry.hash, 8, 4) : "—")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
