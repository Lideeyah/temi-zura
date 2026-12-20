"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
import { formatMoney, nairaToKobo } from "@/lib/format";
import { actions } from "@/lib/demo/store";
import type { Merchant } from "@/lib/demo/seed";
import { JURISDICTIONS, NOT_PILOTED_BADGE, validateNationalNumber, type JurisdictionCode } from "@/lib/regions";
import type { AccountResponse, CreditsResponse, RailErrorResponse } from "@/lib/rail/types";
import { splitDeposit } from "@/lib/settlement";
import { Badge, Button, Field, ICON, MetricRow, Notice, Select, Tabs, TextInput } from "../ui/primitives";
import { SandboxLabel } from "./sandbox-label";
import { useRailConfigured } from "./use-rail-status";

type Phase =
  | { kind: "idle" }
  | { kind: "requesting" }
  | { kind: "unconfigured"; message: string }
  | { kind: "error"; message: string };

const POLL_MS = 5000;
const PENDING_POLL_LIMIT = 24;

function groupAccount(n: string) {
  return n.replace(/^(\d{3})(\d{3})(\d+)$/, "$1 $2 $3");
}

export function FundReserve({ merchant }: { merchant: Merchant }) {
  const [tab, setTab] = useState<"bank" | "simulate">("bank");
  const [jurisdiction, setJurisdiction] = useState<JurisdictionCode>(merchant.phone.jurisdiction);
  const [phone, setPhone] = useState(merchant.phone.national);
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const [lastCredit, setLastCredit] = useState<{ reference: string; amount: number } | null>(null);
  const pendingPolls = useRef(0);
  const configured = useRailConfigured();
  const rail = merchant.rail;

  useEffect(() => {
    setJurisdiction(merchant.phone.jurisdiction);
    setPhone(merchant.phone.national);
    setPhase({ kind: "idle" });
    setLastCredit(null);
    pendingPolls.current = 0;
  }, [merchant.id, merchant.phone.jurisdiction, merchant.phone.national]);

  const phoneCheck = validateNationalNumber(jurisdiction, phone);
  const selected = JURISDICTIONS.find((j) => j.code === jurisdiction)!;

  async function openAccount() {
    if (!phoneCheck.ok || jurisdiction !== "NG") return;
    setPhase({ kind: "requesting" });
    try {
      const [firstName, ...rest] = merchant.name.split(" ");
      const res = await fetch("/api/rail/account", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ merchantId: merchant.id, firstName, lastName: rest.join(" "), phone: phoneCheck.e164 }),
      });
      const body = (await res.json()) as (AccountResponse & { customerId?: number }) | RailErrorResponse;
      if (!body.ok) {
        setPhase(
          body.error === "RailNotConfigured" || res.status === 503
            ? { kind: "unconfigured", message: body.message }
            : { kind: "error", message: `${body.error}: ${body.message}` },
        );
        return;
      }
      actions.setRail(merchant.id, {
        status: body.status,
        customerCode: body.customerCode,
        customerId: body.customerId,
        accountNumber: body.accountNumber,
        bankName: body.bankName,
        accountName: body.accountName,
        requestedAt: new Date().toISOString(),
      });
      setPhase({ kind: "idle" });
    } catch {
      setPhase({ kind: "error", message: "Could not reach the payments rail. Check the connection and try again." });
    }
  }

  const checkAssignment = useCallback(async () => {
    if (!rail || rail.status !== "pending") return;
    try {
      const res = await fetch(`/api/rail/account?customer=${encodeURIComponent(rail.customerCode)}`);
      const body = (await res.json()) as (AccountResponse & { customerId?: number }) | RailErrorResponse;
      if (body.ok && body.status === "assigned") {
        actions.setRail(merchant.id, { ...rail, ...body, customerId: body.customerId ?? rail.customerId, status: "assigned" });
      }
    } catch {
      // Keep polling; a transient failure is not a verdict.
    }
  }, [merchant.id, rail]);

  const checkCredits = useCallback(async () => {
    if (!rail || rail.status !== "assigned") return;
    try {
      const params = new URLSearchParams({ customer: rail.customerCode });
      if (rail.customerId) params.set("id", String(rail.customerId));
      const res = await fetch(`/api/rail/credits?${params}`);
      const body = (await res.json()) as CreditsResponse | RailErrorResponse;
      if (!body.ok) return;
      for (const credit of body.credits) {
        const split = actions.credit(merchant.id, credit.amount, credit.reference, `Paystack transfer to ${rail.accountNumber} · ${credit.source}`);
        if (split) setLastCredit({ reference: credit.reference, amount: credit.amount });
      }
    } catch {
      // Next poll will try again.
    }
  }, [merchant.id, rail]);

  useEffect(() => {
    if (!rail || !configured) return;
    const tick = () => {
      if (rail.status === "pending") {
        if (pendingPolls.current++ < PENDING_POLL_LIMIT) void checkAssignment();
      } else {
        void checkCredits();
      }
    };
    tick();
    const timer = window.setInterval(tick, POLL_MS);
    return () => window.clearInterval(timer);
  }, [rail, configured, checkAssignment, checkCredits]);

  function simulateTransfer() {
    const amount = nairaToKobo(50_000);
    const reference = `LOCAL-${Date.now().toString(36).toUpperCase()}`;
    actions.credit(merchant.id, amount, reference, "Simulated in-app · no Paystack transfer");
    setLastCredit({ reference, amount });
  }

  const sample = splitDeposit(nairaToKobo(50_000));

  return (
    <div className="space-y-5" data-testid="fund-reserve">
      <Tabs
        label="How to fund"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "bank", label: "Bank transfer", hint: "A Paystack dedicated account, test mode", testId: "fund-tab-bank" },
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
      ) : rail?.status === "assigned" ? (
        <div className="space-y-3">
          <SandboxLabel />
          <div className="rounded-control border border-ochre/28 bg-ochre/7 px-3.5 py-3">
            <p className="eyebrow">Account number</p>
            <p className="tabular mt-1 text-[26px] font-medium tracking-[-0.01em]" data-testid="rail-account-number">
              {groupAccount(rail.accountNumber ?? "")}
            </p>
            <div className="mt-2 border-t border-ochre/28 pt-1.5">
              <MetricRow label="Bank" value={rail.bankName ?? "Test Bank"} />
              <MetricRow label="Account name" value={rail.accountName ?? merchant.name} />
            </div>
          </div>
          <Notice tone="ochre" title="Real account number, test money.">
            Paystack issued this number in test mode. To fund it, open Paystack’s demo bank app, sign in with account{" "}
            <span className="tabular text-ink">123 000 164 4</span> and PIN <span className="tabular text-ink">0000</span>, and
            transfer to the number above. Each transfer splits 85/15 the moment it lands.
          </Notice>
        </div>
      ) : rail?.status === "pending" ? (
        <div className="space-y-3" role="status">
          <SandboxLabel />
          <Notice tone="steel" icon={<Loader2 {...ICON} className="animate-spin" aria-hidden />} title="Paystack is assigning your account number.">
            Assignment is asynchronous. This checks every {POLL_MS / 1000} seconds; your reserve works in the meantime.
          </Notice>
          <Button variant="outline" onClick={() => void checkAssignment()}>
            Check now
          </Button>
        </div>
      ) : (
        <div className="space-y-4">
          <p className="text-[13px] leading-relaxed text-slate-strong">
            Get a dedicated account number from Paystack. Anything sent to it splits into your Tier 1 and the mutual buffer
            on arrival.
          </p>
          <Field
            label="Phone number"
            suffix={`${selected.dialCode} · ${selected.nationalLength} digits`}
            error={
              !phoneCheck.ok && phone.length > 0 ? (
                <>
                  {phoneCheck.error}
                  {phoneCheck.hint ? <span className="font-sans text-slate-strong"> · {phoneCheck.hint}</span> : null}
                </>
              ) : null
            }
          >
            <div className="flex gap-2">
              <div className="w-[6.75rem] shrink-0">
                <Select aria-label="Country" value={jurisdiction} onChange={(e) => setJurisdiction(e.target.value as JurisdictionCode)}>
                  {JURISDICTIONS.map((j) => (
                    <option key={j.code} value={j.code}>
                      {j.dialCode} {j.code}
                    </option>
                  ))}
                </Select>
              </div>
              <TextInput
                type="tel"
                inputMode="numeric"
                autoComplete="tel-national"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder={selected.example}
                aria-invalid={!phoneCheck.ok}
                className="min-w-0 flex-1"
              />
            </div>
          </Field>
          {selected.status !== "pilot" ? (
            <p className="flex flex-wrap items-center gap-2 text-[11px] text-slate-strong">
              <Badge tone="ochre">{NOT_PILOTED_BADGE}</Badge> Funding accounts are issued in Nigeria only.
            </p>
          ) : null}
          <Button
            block
            onClick={() => void openAccount()}
            loading={phase.kind === "requesting"}
            disabled={!configured || !phoneCheck.ok || jurisdiction !== "NG"}
            disabledReason={
              configured === false
                ? "The payments rail is not configured on this deployment, so Paystack cannot issue an account here. Use Simulate; everything else works without it."
                : configured === null
                  ? "Checking whether the payments rail is configured."
                  : jurisdiction !== "NG"
                    ? "Funding accounts are issued in Nigeria only."
                    : "Enter a valid phone number first."
            }
            data-testid="rail-open-account"
          >
            {phase.kind === "requesting" ? "Requesting" : "Get my account number"}
          </Button>
        </div>
      )}
      </div>

      {phase.kind === "unconfigured" ? (
        <Notice tone="neutral" title="The payments rail is not configured here." role="status">
          {phase.message}
        </Notice>
      ) : null}
      {phase.kind === "error" ? <Notice tone="rust" title={phase.message} role="alert" /> : null}

      {lastCredit ? (
        <Notice tone="moss" icon={<CheckCircle2 {...ICON} aria-hidden />} title={<span data-testid="last-credit">Credited {formatMoney(lastCredit.amount)} · {lastCredit.reference}</span>} role="status" />
      ) : null}
    </div>
  );
}
