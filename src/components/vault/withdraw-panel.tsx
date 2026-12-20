"use client";

import { useId, useState } from "react";
import { TIER1_WITHDRAWAL_FEE_BPS } from "@/lib/constants";
import { formatBps, formatMoney, parseMoneyInput } from "@/lib/format";
import { actions } from "@/lib/demo/store";
import type { Merchant } from "@/lib/demo/seed";
import { SettlementError, withdrawTier1 } from "@/lib/settlement";
import { Button, Card, CardHeader, Money } from "../ui";

export function WithdrawPanel({ merchant }: { merchant: Merchant }) {
  const inputId = useId();
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ amount: number; fee: number } | null>(null);

  const amount = parseMoneyInput(text);
  const fee = amount && amount > 0 && amount <= merchant.book.tier1 ? withdrawTier1(merchant.book, amount).fee : 0;

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setDone(null);
    if (amount === null) {
      setError("Enter an amount in naira, for example 25,000.");
      return;
    }
    try {
      actions.withdraw(merchant.id, amount, { mode: "in-app" });
      setDone({ amount, fee: 0 });
      setText("");
      setError(null);
    } catch (e) {
      setError(e instanceof SettlementError ? e.message : "The withdrawal did not go through. Try again.");
    }
  }

  return (
    <Card>
      <CardHeader label="Withdraw" title="Take your Tier 1 out" />
      <form onSubmit={submit} className="space-y-4 p-5" noValidate>
        <div>
          <div className="flex items-baseline justify-between">
            <label htmlFor={inputId} className="text-sm font-medium">
              Amount
            </label>
            <button
              type="button"
              className="min-h-8 text-sm text-muted underline-offset-4 hover:text-ink hover:underline"
              onClick={() => setText(formatMoney(merchant.book.tier1, { decimals: "auto" }).replace("₦", ""))}
              data-testid="withdraw-max"
            >
              All of it
            </button>
          </div>
          <div className="mt-2 flex items-center rounded-control border border-hairline bg-paper focus-within:border-ink">
            <span className="num pl-3 text-muted" aria-hidden>
              ₦
            </span>
            <input
              id={inputId}
              inputMode="decimal"
              autoComplete="off"
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setError(null);
              }}
              placeholder="25,000"
              aria-invalid={Boolean(error)}
              aria-describedby={`${inputId}-fee`}
              data-testid="withdraw-amount"
              className="num h-11 w-full bg-transparent px-2 text-base outline-none"
            />
          </div>
          {error ? (
            <p className="num mt-2 text-sm text-rust" role="alert" data-testid="withdraw-error">
              {error}
            </p>
          ) : null}
        </div>
        <dl id={`${inputId}-fee`} className="divide-y divide-hairline rounded-control border border-hairline text-sm">
          <div className="flex justify-between px-3 py-2">
            <dt className="text-muted">Fee</dt>
            <dd className="num" data-testid="withdraw-fee">
              {formatMoney(fee)} · {formatBps(TIER1_WITHDRAWAL_FEE_BPS)}
            </dd>
          </div>
          <div className="flex justify-between px-3 py-2">
            <dt className="text-muted">Notice</dt>
            <dd>None</dd>
          </div>
          <div className="flex justify-between px-3 py-2">
            <dt className="text-muted">Available</dt>
            <dd>
              <Money kobo={merchant.book.tier1} />
            </dd>
          </div>
        </dl>
        <Button type="submit" className="w-full" data-testid="withdraw-submit">
          Withdraw at {formatBps(TIER1_WITHDRAWAL_FEE_BPS)}
        </Button>
        {done ? (
          <p className="text-sm text-moss" role="status" data-testid="withdraw-done">
            <Money kobo={done.amount} /> withdrawn. Fee <Money kobo={done.fee} />. Settled in-app.
          </p>
        ) : null}
      </form>
    </Card>
  );
}
