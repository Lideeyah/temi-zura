"use client";

import { useState } from "react";
import { CheckCircle2, CircleAlert } from "lucide-react";
import { TIER1_WITHDRAWAL_FEE_BPS } from "@/lib/constants";
import { formatBps, formatMoney, formatMoneyExact, parseMoneyInput } from "@/lib/format";
import { actions } from "@/lib/demo/store";
import type { Merchant } from "@/lib/demo/seed";
import { NG_BANKS, NUBAN_LENGTH, type RailErrorResponse, type WithdrawResponse } from "@/lib/rail/types";
import { SettlementError, withdrawTier1 } from "@/lib/settlement";
import { Button, Field, ICON, MetricRow, Money, Notice, Segmented, Select, TextInput } from "../ui/primitives";
import { SandboxLabel } from "./sandbox-label";

type Destination = "in-app" | "bank";
type Outcome = { amount: number; fee: number; mode: "in-app" | "bank"; note: string };

export function WithdrawPanel({ merchant }: { merchant: Merchant }) {
  const [text, setText] = useState("");
  const [destination, setDestination] = useState<Destination>("in-app");
  const [bankCode, setBankCode] = useState(NG_BANKS[0].code);
  const [accountNumber, setAccountNumber] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<Outcome | null>(null);

  const amount = parseMoneyInput(text);
  const fee = amount && amount > 0 && amount <= merchant.book.tier1 ? withdrawTier1(merchant.book, amount).fee : 0;
  const accountValid = new RegExp(`^\\d{${NUBAN_LENGTH}}$`).test(accountNumber);
  const empty = merchant.book.tier1 === 0;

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
    <form onSubmit={submit} className="space-y-5" noValidate>
      <Field
        label="Amount"
        suffix={
          <button
            type="button"
            className="focus-ring -my-2 rounded-control px-1 py-2 text-slate-strong underline-offset-4 hover:text-ink hover:underline"
            onClick={() => {
              setText(formatMoneyExact(merchant.book.tier1));
              setError(null);
            }}
            data-testid="withdraw-max"
          >
            All of it · {formatMoney(merchant.book.tier1)}
          </button>
        }
        error={error ? <span data-testid="withdraw-error">{error}</span> : null}
      >
        <div className="relative">
          <span className="tabular pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[13px] text-slate-soft" aria-hidden>
            ₦
          </span>
          <TextInput
            inputMode="decimal"
            autoComplete="off"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setError(null);
            }}
            placeholder="25,000"
            aria-invalid={Boolean(error)}
            data-testid="withdraw-amount"
            className="pl-7"
          />
        </div>
      </Field>

      <div>
        <p className="eyebrow">Destination</p>
        <div className="mt-1.5">
          <Segmented
            label="Destination"
            value={destination}
            onChange={setDestination}
            options={[
              { id: "in-app", label: "In-app", testId: "withdraw-dest-in-app" },
              { id: "bank", label: "To a bank", testId: "withdraw-dest-bank" },
            ]}
          />
        </div>
      </div>

      {destination === "bank" ? (
        <div className="space-y-3">
          <SandboxLabel />
          <Field label="Bank">
            <Select value={bankCode} onChange={(e) => setBankCode(e.target.value)}>
              {NG_BANKS.map((b) => (
                <option key={b.code} value={b.code}>
                  {b.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field
            label="Account number"
            suffix={`${accountNumber.length}/${NUBAN_LENGTH}`}
            hint="Tries a real Paystack transfer. If transfers are not enabled on this account, the withdrawal settles in-app and the ledger says so."
          >
            <TextInput
              inputMode="numeric"
              autoComplete="off"
              maxLength={NUBAN_LENGTH}
              value={accountNumber}
              onChange={(e) => setAccountNumber(e.target.value.replace(/\D/g, ""))}
              placeholder={`${NUBAN_LENGTH}-digit account number`}
            />
          </Field>
        </div>
      ) : null}

      <div className="rounded-control border border-hairline bg-paper-raised px-3 py-2.5">
        <MetricRow label="Fee" value={`${formatMoney(fee)} · ${formatBps(TIER1_WITHDRAWAL_FEE_BPS)}`} tone="moss" testId="withdraw-fee" />
        <MetricRow label="Notice period" value="None" />
        <MetricRow label="Lock-up" value="None" />
        <MetricRow label="Available" value={<Money kobo={merchant.book.tier1} />} />
      </div>

      <Button
        type="submit"
        block
        loading={busy}
        disabled={empty}
        disabledReason="Your Tier 1 is empty. Fund the reserve first."
        data-testid="withdraw-submit"
      >
        {busy ? "Withdrawing" : `Withdraw at ${formatBps(TIER1_WITHDRAWAL_FEE_BPS)}`}
      </Button>

      {done ? (
        <Notice
          tone={done.mode === "bank" ? "moss" : "neutral"}
          icon={<CheckCircle2 {...ICON} aria-hidden />}
          title={
            <span data-testid="withdraw-done">
              {formatMoney(done.amount)} withdrawn. Fee {formatMoney(done.fee)}.
            </span>
          }
          role="status"
        >
          {done.note}
        </Notice>
      ) : null}
      {error && destination === "bank" ? (
        <Notice tone="rust" icon={<CircleAlert {...ICON} aria-hidden />} title="Nothing was withdrawn." />
      ) : null}
    </form>
  );
}
