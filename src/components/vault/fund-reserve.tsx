"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Landmark, Loader2 } from "lucide-react";
import { formatMoney, nairaToKobo } from "@/lib/format";
import { actions } from "@/lib/demo/store";
import type { Merchant } from "@/lib/demo/seed";
import { JURISDICTIONS, NOT_PILOTED_BADGE, validateNationalNumber, type JurisdictionCode } from "@/lib/regions";
import type { AccountResponse, CreditsResponse, RailErrorResponse } from "@/lib/rail/types";
import { splitDeposit } from "@/lib/settlement";
import { Badge, Button, Card, CardHeader, Money, SandboxLabel } from "../ui";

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
  const phoneId = useId();
  const [jurisdiction, setJurisdiction] = useState<JurisdictionCode>(merchant.phone.jurisdiction);
  const [phone, setPhone] = useState(merchant.phone.national);
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const [lastCredit, setLastCredit] = useState<{ reference: string; amount: number } | null>(null);
  const pendingPolls = useRef(0);
  const [configured, setConfigured] = useState<boolean | null>(null);
  const rail = merchant.rail;

  useEffect(() => {
    let cancelled = false;
    fetch("/api/rail/status")
      .then((r) => r.json() as Promise<{ configured?: boolean }>)
      .then((b) => {
        if (!cancelled) setConfigured(Boolean(b.configured));
      })
      .catch(() => {
        if (!cancelled) setConfigured(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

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
    <Card data-testid="fund-reserve">
      <CardHeader label="Fund reserve" title="Your own account number" aside={<Landmark className="size-4 text-muted" aria-hidden />} />
      <div className="space-y-4 p-5">
        {rail?.status === "assigned" ? (
          <div className="space-y-3">
            <SandboxLabel />
            <div className="rounded-control border border-ochre/35 bg-ochre/[0.05] p-4">
              <p className="label">Account number</p>
              <p className="num mt-1 text-2xl font-medium tracking-wide" data-testid="rail-account-number">
                {groupAccount(rail.accountNumber ?? "")}
              </p>
              <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
                <div>
                  <dt className="text-muted">Bank</dt>
                  <dd>{rail.bankName ?? "Test Bank"}</dd>
                </div>
                <div>
                  <dt className="text-muted">Account name</dt>
                  <dd className="truncate">{rail.accountName ?? merchant.name}</dd>
                </div>
              </dl>
            </div>
            <p className="text-sm leading-6 text-muted">
              This account number is real and issued by Paystack. The money is not: it is Paystack test mode. To fund it,
              open Paystack’s demo bank app, sign in with account <span className="num text-ink">123 000 164 4</span> and
              PIN <span className="num text-ink">0000</span>, and transfer to the number above. Each transfer splits 85/15
              the moment it lands.
            </p>
          </div>
        ) : rail?.status === "pending" ? (
          <div className="space-y-3" role="status">
            <SandboxLabel />
            <p className="flex items-center gap-2 text-sm text-steel">
              <Loader2 className="size-4 animate-spin" aria-hidden /> Paystack is assigning your account number.
            </p>
            <p className="text-xs text-muted">
              Assignment is asynchronous. This checks every {POLL_MS / 1000} seconds; your reserve works in the meantime.
            </p>
            <Button variant="secondary" onClick={() => void checkAssignment()}>
              Check now
            </Button>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-sm leading-6 text-muted">
              Get a dedicated account number from Paystack. Anything sent to it splits into your Tier 1 and the mutual
              buffer on arrival.
            </p>
            <div>
              <label htmlFor={phoneId} className="text-sm font-medium">
                Phone number
              </label>
              <div className="mt-2 flex gap-2">
                <select
                  aria-label="Country"
                  value={jurisdiction}
                  onChange={(e) => setJurisdiction(e.target.value as JurisdictionCode)}
                  className="num h-11 rounded-control border border-hairline bg-paper px-2 text-sm"
                >
                  {JURISDICTIONS.map((j) => (
                    <option key={j.code} value={j.code}>
                      {j.dialCode} {j.name}
                    </option>
                  ))}
                </select>
                <input
                  id={phoneId}
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel-national"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder={selected.example}
                  aria-invalid={!phoneCheck.ok}
                  className="num h-11 min-w-0 flex-1 rounded-control border border-hairline bg-paper px-3 text-sm"
                />
              </div>
              {!phoneCheck.ok && phone.length > 0 ? (
                <p className="num mt-2 text-xs text-rust">
                  {phoneCheck.error}
                  {phoneCheck.hint ? <span className="font-sans text-muted"> · {phoneCheck.hint}</span> : null}
                </p>
              ) : null}
              {selected.status !== "pilot" ? (
                <p className="mt-2 flex items-center gap-2 text-xs text-muted">
                  <Badge tone="ochre">{NOT_PILOTED_BADGE}</Badge> Funding accounts are issued in Nigeria only.
                </p>
              ) : null}
            </div>
            <Button
              className="w-full"
              onClick={() => void openAccount()}
              disabled={!configured || !phoneCheck.ok || jurisdiction !== "NG" || phase.kind === "requesting"}
              data-testid="rail-open-account"
            >
              {phase.kind === "requesting" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
              Get my account number
            </Button>
          </div>
        )}

        {phase.kind === "unconfigured" || configured === false ? (
          <p className="rounded-control border border-hairline bg-paper p-3 text-xs leading-5 text-muted" role="status">
            The payments rail is not configured on this deployment, so Paystack cannot issue an account here. Everything
            else in the vault works without it.
          </p>
        ) : null}
        {phase.kind === "error" ? (
          <p className="num text-xs text-rust" role="alert">
            {phase.message}
          </p>
        ) : null}

        <div className="border-t border-hairline pt-4">
          <Button variant="ghost" className="w-full justify-between px-0 text-muted hover:bg-transparent hover:text-ink" onClick={simulateTransfer} data-testid="simulate-deposit">
            <span>Simulate a {formatMoney(nairaToKobo(50_000))} transfer in-app</span>
            <span className="num text-xs">
              {formatMoney(sample.tier1)} / {formatMoney(sample.tier2)}
            </span>
          </Button>
          <p className="text-xs text-muted">Labelled as simulated in the ledger. No Paystack call is made.</p>
        </div>

        {lastCredit ? (
          <p className="text-sm text-moss" role="status" data-testid="last-credit">
            Credited <Money kobo={lastCredit.amount} /> · <span className="num">{lastCredit.reference}</span>
          </p>
        ) : null}
      </div>
    </Card>
  );
}
