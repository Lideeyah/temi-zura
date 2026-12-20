"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
import { formatMoney, formatMoneyExact, nairaToKobo, parseMoneyInput } from "@/lib/format";
import { actions } from "@/lib/demo/store";
import type { Merchant, PendingDeposit } from "@/lib/demo/seed";
import { DEPOSIT_WINDOW_MINUTES, depositAmountError } from "@/lib/rail/charge";
import type { DepositAccountResponse, DepositStatusResponse, RailErrorResponse } from "@/lib/rail/types";
import { splitDeposit } from "@/lib/settlement";
import { Button, Field, ICON, MetricRow, Notice, Tabs, TextInput } from "../ui/primitives";
import { SandboxLabel } from "./sandbox-label";
import { useRailConfigured } from "./use-rail-status";

type Phase =
  | { kind: "idle" }
  | { kind: "requesting" }
  | { kind: "unconfigured"; message: string }
  | { kind: "error"; message: string }
  | { kind: "failed"; reference: string; status: string };

const POLL_MS = 3000;
/** Keep checking a little past expiry, in case a transfer landed at the last moment. */
const GRACE_MS = 60_000;
const DEFAULT_AMOUNT = nairaToKobo(50_000);

function groupAccount(n: string) {
  return n.replace(/^(\d{3})(\d{3})(\d+)$/, "$1 $2 $3");
}

function clockTime(iso: string) {
  return new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

function timeLeft(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function FundReserve({ merchant }: { merchant: Merchant }) {
  const [tab, setTab] = useState<"bank" | "simulate">("bank");
  const [amountText, setAmountText] = useState(formatMoneyExact(DEFAULT_AMOUNT));
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const [lastCredit, setLastCredit] = useState<{ reference: string; amount: number; by: string } | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const configured = useRailConfigured();
  const pending = merchant.pendingDeposit;

  useEffect(() => {
    setPhase({ kind: "idle" });
    setLastCredit(null);
  }, [merchant.id]);

  const amount = parseMoneyInput(amountText);
  const amountError = amount === null ? "Enter an amount in naira, such as 50,000." : depositAmountError(amount);

  async function requestDeposit() {
    if (amount === null || amountError) return;
    setPhase({ kind: "requesting" });
    try {
      const res = await fetch("/api/rail/deposit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ merchantId: merchant.id, email: merchant.email || `${merchant.id}@example.com`, amount }),
      });
      const body = (await res.json()) as DepositAccountResponse | RailErrorResponse;
      if (!body.ok) {
        setPhase(
          body.error === "RailNotConfigured"
            ? { kind: "unconfigured", message: body.message }
            : { kind: "error", message: `${body.error}: ${body.message}` },
        );
        return;
      }
      const deposit: PendingDeposit = {
        reference: body.reference,
        amount: body.amount,
        accountNumber: body.accountNumber,
        accountName: body.accountName,
        bankName: body.bankName,
        expiresAt: body.expiresAt,
        requestedAt: new Date().toISOString(),
      };
      actions.setPendingDeposit(merchant.id, deposit);
      setNow(Date.now());
      setPhase({ kind: "idle" });
    } catch {
      setPhase({ kind: "error", message: "Could not reach the payments rail. Your reserve is unchanged; try again, or use Simulate." });
    }
  }

  const checkDeposit = useCallback(async () => {
    if (!pending) return;
    try {
      const res = await fetch(`/api/rail/deposit?reference=${encodeURIComponent(pending.reference)}`);
      const body = (await res.json()) as DepositStatusResponse | RailErrorResponse;
      if (!body.ok) return;
      if (body.state === "paid" && body.amount) {
        const by = body.confirmedBy === "webhook" ? "signed webhook" : "Paystack read-back";
        actions.credit(merchant.id, body.amount, body.reference, `Paystack bank transfer · confirmed by ${by}`);
        actions.setPendingDeposit(merchant.id, undefined);
        setLastCredit({ reference: body.reference, amount: body.amount, by });
      } else if (body.state === "failed") {
        actions.setPendingDeposit(merchant.id, undefined);
        setPhase({ kind: "failed", reference: body.reference, status: body.paystackStatus ?? "failed" });
      }
    } catch {
      // A transient failure is not a verdict; the next check tries again.
    }
  }, [merchant.id, pending]);

  const expiresAt = pending ? new Date(pending.expiresAt).getTime() : 0;
  const expired = Boolean(pending) && now > expiresAt;
  const stillChecking = Boolean(pending) && now <= expiresAt + GRACE_MS;

  // Tick the countdown once a second while a deposit is open.
  useEffect(() => {
    if (!pending) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [pending]);

  // The webhook is the source of truth; this asks where it stands every few seconds.
  useEffect(() => {
    if (!pending || !configured || !stillChecking) return;
    void checkDeposit();
    const timer = window.setInterval(() => void checkDeposit(), POLL_MS);
    return () => window.clearInterval(timer);
  }, [pending, configured, stillChecking, checkDeposit]);

  function startOver() {
    actions.setPendingDeposit(merchant.id, undefined);
    setPhase({ kind: "idle" });
  }

  function simulateTransfer() {
    const simulated = nairaToKobo(50_000);
    const reference = `LOCAL-${Date.now().toString(36).toUpperCase()}`;
    actions.credit(merchant.id, simulated, reference, "Simulated in-app · no Paystack transfer");
    setLastCredit({ reference, amount: simulated, by: "simulation" });
  }

  const sample = splitDeposit(nairaToKobo(50_000));
  const preview = amount !== null && !amountError ? splitDeposit(amount) : null;

  return (
    <div className="space-y-5" data-testid="fund-reserve">
      <Tabs
        label="How to fund"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "bank", label: "Bank transfer", hint: "One-time account for one deposit, test mode", testId: "fund-tab-bank" },
          { id: "simulate", label: "Simulate", hint: "An in-app credit, no Paystack call", testId: "fund-tab-simulate" },
        ]}
      />

      <div key={tab} className="enter">
        {tab === "simulate" ? (
          <div className="space-y-4">
            <div className="rounded-control border border-hairline bg-paper-raised px-3 py-2.5">
              <MetricRow label="Transfer" value={formatMoney(nairaToKobo(50_000))} />
              <MetricRow label="To Tier 1 · yours" value={formatMoney(sample.tier1)} />
              <MetricRow label="To Tier 2 · the mutual buffer" value={formatMoney(sample.tier2)} tone="moss" />
            </div>
            <Button block variant="outline" onClick={simulateTransfer} data-testid="simulate-deposit">
              Simulate a {formatMoney(nairaToKobo(50_000))} transfer in-app
            </Button>
            <p className="text-[11px] leading-snug text-slate-strong">
              Labelled as simulated in the ledger, with a LOCAL reference. No Paystack call is made.
            </p>
          </div>
        ) : pending && !expired ? (
          <div className="space-y-3" data-testid="deposit-open">
            <SandboxLabel />
            <div className="rounded-control border border-ochre/28 bg-ochre/7 px-3.5 py-3">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <p className="eyebrow">Send exactly</p>
                <p className="tabular text-[11px] text-slate-strong" data-testid="deposit-expires">
                  Valid until {clockTime(pending.expiresAt)} · {timeLeft(expiresAt - now)} left
                </p>
              </div>
              <p className="tabular mt-1 text-[26px] font-medium tracking-[-0.01em]" data-testid="deposit-send-amount">
                {formatMoneyExact(pending.amount)}
              </p>
              <div className="mt-2 border-t border-ochre/28 pt-1.5">
                <MetricRow
                  label="Account number · this deposit only"
                  value={<span data-testid="deposit-account-number">{groupAccount(pending.accountNumber)}</span>}
                  strong
                />
                <MetricRow label="Bank" value={pending.bankName || "—"} />
                <MetricRow label="Account name" value={pending.accountName || "—"} />
                <MetricRow label="Reference" value={pending.reference} />
              </div>
            </div>
            <Notice
              tone="steel"
              role="status"
              icon={<Loader2 {...ICON} className="animate-spin" aria-hidden />}
              title={<span data-testid="deposit-waiting">Waiting for Paystack to confirm this deposit.</span>}
            >
              This number accepts this amount once and expires at {clockTime(pending.expiresAt)}; it is not an account you
              keep. When Paystack marks the transfer successful, the signed webhook credits it and this panel resolves on its
              own. It also checks every {POLL_MS / 1000} seconds in case the webhook is slow.
            </Notice>
            <Button variant="ghost" onClick={startOver} className="px-3">
              Discard this account number
            </Button>
          </div>
        ) : pending && expired ? (
          <div className="space-y-3" data-testid="deposit-expired">
            <Notice tone="neutral" title={`This account number expired at ${clockTime(pending.expiresAt)}.`} role="status">
              {stillChecking
                ? "Checking once more in case a transfer landed at the last moment."
                : `Nothing was confirmed for ${formatMoneyExact(pending.amount)}, so nothing was credited. Ask for a new account number to try again.`}
            </Notice>
            <Button block variant="outline" onClick={startOver} disabled={stillChecking} disabledReason="Still checking the last moments of this deposit.">
              Start a new deposit
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-[13px] leading-relaxed text-slate-strong">
              Paystack issues an account number for this one deposit. It accepts the exact amount below, stays valid for{" "}
              {DEPOSIT_WINDOW_MINUTES} minutes, and then expires. It is not a standing account you keep; each deposit gets its
              own.
            </p>
            <Field
              label="Amount to deposit"
              error={amountText.length > 0 && amountError ? <span data-testid="deposit-amount-error">{amountError}</span> : null}
            >
              <div className="relative">
                <span className="tabular pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[13px] text-slate-soft" aria-hidden>
                  ₦
                </span>
                <TextInput
                  inputMode="decimal"
                  autoComplete="off"
                  value={amountText}
                  onChange={(e) => setAmountText(e.target.value)}
                  placeholder="50,000"
                  aria-invalid={Boolean(amountError)}
                  data-testid="deposit-amount"
                  className="pl-7"
                />
              </div>
            </Field>
            {preview ? (
              <div className="rounded-control border border-hairline bg-paper-raised px-3 py-2.5">
                <MetricRow label="To Tier 1 · yours" value={formatMoney(preview.tier1)} />
                <MetricRow label="To Tier 2 · the mutual buffer" value={formatMoney(preview.tier2)} tone="moss" />
              </div>
            ) : null}
            <Button
              block
              onClick={() => void requestDeposit()}
              loading={phase.kind === "requesting"}
              disabled={!configured || Boolean(amountError)}
              disabledReason={
                configured === false
                  ? "The payments rail is not configured on this deployment, so Paystack cannot issue an account number here. Use Simulate; everything else works without it."
                  : configured === null
                    ? "Checking whether the payments rail is configured."
                    : (amountError ?? undefined)
              }
              data-testid="rail-request-deposit"
            >
              {phase.kind === "requesting" ? "Requesting" : "Get an account number for this deposit"}
            </Button>
          </div>
        )}
      </div>

      {phase.kind === "unconfigured" ? (
        <Notice tone="neutral" title="The payments rail is not configured here." role="status">
          {phase.message} Use Simulate; the rest of the vault works without it.
        </Notice>
      ) : null}
      {phase.kind === "error" ? (
        <Notice tone="rust" title={<span data-testid="deposit-error">{phase.message}</span>} role="alert">
          Nothing was credited and your reserve is unchanged. Simulate still works.
        </Notice>
      ) : null}
      {phase.kind === "failed" ? (
        <Notice tone="rust" title={`Paystack marked this deposit ${phase.status}.`} role="alert">
          Nothing was credited for reference <span className="tabular">{phase.reference}</span>.
        </Notice>
      ) : null}

      {lastCredit ? (
        <Notice
          tone="moss"
          icon={<CheckCircle2 {...ICON} aria-hidden />}
          title={<span data-testid="last-credit">Credited {formatMoney(lastCredit.amount)} · {lastCredit.reference}</span>}
          role="status"
        >
          {lastCredit.by === "simulation" ? "Simulated in-app." : `Confirmed by ${lastCredit.by}. Split 85/15 on arrival.`}
        </Notice>
      ) : null}
    </div>
  );
}
