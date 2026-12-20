"use client";

import { useState } from "react";
import { Cog, Store } from "lucide-react";
import { activeMerchant, useDemo } from "@/lib/demo/store";
import { Card, cx } from "../ui";
import { VaultSkeleton } from "../vault/skeleton";
import { MachineryTrack } from "./machinery-track";
import { PropertyTrack } from "./property-track";

type Track = "machinery" | "property";

export function RegisterView() {
  const demo = useDemo();
  const [track, setTrack] = useState<Track>("machinery");
  if (!demo) return <VaultSkeleton />;
  const merchant = activeMerchant(demo);

  return (
    <div className="space-y-6">
      <div>
        <p className="label">Register an asset · {merchant.name}</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight">Bind the thing your business runs on</h1>
        <p className="mt-2 max-w-prose text-muted">
          Registration fixes an identity that a future claim must reproduce exactly. Nothing leaves this device.
        </p>
      </div>
      <div role="tablist" aria-label="Registration track" className="grid gap-2 sm:grid-cols-2">
        {(
          [
            ["machinery", "Track A · Movable machinery", "The camera reads the serial plate.", Cog],
            ["property", "Track B · Commercial property", "GPS cell bound to the prepaid meter.", Store],
          ] as const
        ).map(([key, title, body, Icon]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={track === key}
            aria-controls={`panel-${key}`}
            onClick={() => setTrack(key)}
            data-testid={`track-${key}`}
            className={cx(
              "flex min-h-16 items-start gap-3 rounded-card border p-4 text-left transition-colors",
              track === key ? "border-ink bg-surface" : "border-hairline hover:border-ink/30",
            )}
          >
            <Icon className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden />
            <span>
              <span className="block text-sm font-medium">{title}</span>
              <span className="mt-0.5 block text-xs text-muted">{body}</span>
            </span>
          </button>
        ))}
      </div>
      <Card className="p-5 sm:p-6" id={`panel-${track}`} role="tabpanel">
        {track === "machinery" ? <MachineryTrack demo={demo} merchant={merchant} /> : <PropertyTrack demo={demo} merchant={merchant} />}
      </Card>
    </div>
  );
}
