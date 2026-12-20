"use client";

import { useEffect, useId, useState } from "react";
import { Loader2 } from "lucide-react";
import { TIER1_WITHDRAWAL_FEE_BPS } from "@/lib/constants";
import { formatBps, formatMoney, parseMoneyInput } from "@/lib/format";
import { actions } from "@/lib/demo/store";
import type { Merchant } from "@/lib/demo/seed";
import { NG_BANKS, NUBAN_LENGTH, type RailErrorResponse, type WithdrawResponse } from "@/lib/rail/types";
import { SettlementError, withdrawTier1 } from "@/lib/settlement";
import { Button, Card, CardHeader, cx, Money, SandboxLabel } from "../ui";

type Destination = "in-app" | "bank";
type Outcome = { amount: number; fee: number; mode: "in-app" | "bank"; note: string };

export function WithdrawPanel({ merchant }: { merchant: Merchant }) {
  const inputId = useId();
  const [text, setText] = useState("");
  const [destination, setDestination] = useState<Destination>("in-app");
  const [bankCode, setBankCode] = useState(NG_BANKS[0].code);
  const [accountNumber, setAccountNumber] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<Outcome | null>(null);

  useEffect(() => {
    setText("");
    setError(null);
    setDone(null);
  }, [merchant.id]);

  const amount = parseMoneyInput(text);
  const fee = amount && amount > 0 && amount <= merchant.book.tier1 ? withdrawTier1(merchant.book, amount).fee : 0;
  const accountValid = new RegExp(`^\\d{${NUBAN_LENGTH}}$`).test(accountNumber);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setDone(null);
    if (amount === null) {
      setError("Enter an amount in naira, for example 25,000.");
      return;
    }
    try {
      // Check the amount against Tier 1 before any network call.
      withdrawTier1(merchant.book, amount);
    } catch (e) {
      setError(e instanceof SettlementError ? e.message : "That amount cannot be withdrawn.");
      return;
    }

    if (destination === "in-app") {
      actions.withdraw(merchant.id, amount, { mode: "in-app" });
      setDone({ amount, fee: 0, mode: "in-app", note: "Settled in-app." });
      setText("");
      setError(null);
      return;
    }

    if (!accountValid) {
      setError(`InvalidAccountNumber · account numbers are exactly ${NUBAN_LENGTH} digits.`);
      return;
    }
    setBusy(true);
    try {
      const bank = NG_BANKS.find((b) => b.code === bankCode)!;
      const res = await fetch("/api/rail/withdraw", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount, accountNumber, bankCode, accountName: merchant.name, merchantId: merchant.id }),
      });
      const body = (await res.json()) as WithdrawResponse | RailErrorResponse;
      if (!body.ok) {
        setError(`${body.error} · ${body.message}`);
        return;
      }
      if (body.mode === "bank") {
        actions.withdraw(merchant.id, amount, { mode: "bank", reference: body.reference, bank: bank.name, account: accountNumber });
        setDone({ amount, fee: 0, mode: "bank", note: `Dispatched to ${bank.name} via Paystack, ${body.transferStatus}.` });
      } else {
        actions.withdraw(merchant.id, amount, { mode: "in-app", reason: body.reason });
        setDone({ amount, fee: 0, mode: "in-app", note: `Settled in-app, not dispatched to a bank. ${body.reason}.` });
      }
      setText("");
      setError(null);
    } catch {
      setError("Could not reach the payments rail. Nothing was withdrawn. Try again, or withdraw in-app.");
    } finally {
      setBusy(false);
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
              onClick={() => setText(formatMoney(merchant.book.tier1).replace("₦", ""))}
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
        </div>

        <fieldset>
          <legend className="sr-only">Destination</legend>
          <div className="grid grid-cols-2 gap-1 rounded-control border border-hairline bg-paper p-0.5">
            {(["in-app", "bank"] as const).map((d) => (
              <label
                key={d}
                className={cx(
                  "flex min-h-9 cursor-pointer items-center justify-center rounded-[6px] text-sm has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ink",
                  destination === d ? "bg-surface font-medium text-ink shadow-paper" : "text-muted",
                )}
              >
                <input
                  type="radio"
                  name={`${inputId}-dest`}
                  value={d}
                  checked={destination === d}
                  onChange={() => setDestination(d)}
                  className="sr-only"
                  data-testid={`withdraw-dest-${d}`}
                />
                {d === "in-app" ? "In-app" : "To a bank"}
              </label>
            ))}
          </div>
        </fieldset>

        {destination === "bank" ? (
          <div className="space-y-2">
            <SandboxLabel />
            <select
              aria-label="Bank"
              value={bankCode}
              onChange={(e) => setBankCode(e.target.value)}
              className="h-11 w-full rounded-control border border-hairline bg-paper px-2 text-sm"
            >
              {NG_BANKS.map((b) => (
                <option key={b.code} value={b.code}>
                  {b.name}
                </option>
              ))}
            </select>
            <input
              aria-label="Account number"
              inputMode="numeric"
              autoComplete="off"
              maxLength={NUBAN_LENGTH}
              value={accountNumber}
              onChange={(e) => setAccountNumber(e.target.value.replace(/\D/g, ""))}
              placeholder={`${NUBAN_LENGTH}-digit account number`}
              className="num h-11 w-full rounded-control border border-hairline bg-paper px-3 text-sm"
            />
            <p className="text-xs leading-5 text-muted">
              Tries a real Paystack transfer. If transfers are not enabled on this account, the withdrawal settles in-app
              and the ledger says so.
            </p>
          </div>
        ) : null}

        {error ? (
          <p className="num text-sm text-rust" role="alert" data-testid="withdraw-error">
            {error}
          </p>
        ) : null}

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
        <Button type="submit" className="w-full" disabled={busy} data-testid="withdraw-submit">
          {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
          Withdraw at {formatBps(TIER1_WITHDRAWAL_FEE_BPS)}
        </Button>
        {done ? (
          <p className={cx("text-sm", done.mode === "bank" ? "text-moss" : "text-ink")} role="status" data-testid="withdraw-done">
            <Money kobo={done.amount} /> withdrawn. Fee <Money kobo={done.fee} />. {done.note}
          </p>
        ) : null}
      </form>
    </Card>
  );
}
