"use client";

import Link from "next/link";
import { RotateCcw } from "lucide-react";
import { Wordmark } from "../brand-mark";
import { Badge, Button, ICON, Segmented, StatusDot } from "../ui/primitives";
import { actions, useDemo } from "@/lib/demo/store";
import type { MerchantId } from "@/lib/demo/seed";
import { useRailConfigured } from "./use-rail-status";

const PERSONAS: { id: MerchantId; label: string; testId: string }[] = [
  { id: "mama-tunde", label: "Mama Tunde", testId: "persona-mama-tunde" },
  { id: "chidi", label: "Chidi", testId: "persona-chidi" },
];

export function VaultTopBar() {
  const demo = useDemo();
  const configured = useRailConfigured();

  return (
    <header className="sticky top-0 z-30 border-b border-hairline bg-paper/92 backdrop-blur-sm">
      <div className="mx-auto flex max-w-[1240px] flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 sm:px-6">
        {/* The wordmark is Tèmi, with the grave accent. Never Temi. */}
        <Link href="/" className="focus-ring -m-1 rounded-control p-1" aria-label="Tèmi home">
          <Wordmark />
        </Link>
        <span className="hidden h-5 w-px bg-hairline-strong sm:block" aria-hidden />
        <Badge tone={configured ? "steel" : "neutral"} className="hidden sm:inline-flex" data-testid="rail-pill">
          <StatusDot tone={configured ? "steel" : "neutral"} />
          {configured === null ? "Rail · checking" : configured ? "Paystack · test mode" : "Rail off · seeded path"}
        </Badge>
        <div className="ml-auto flex items-center gap-2">
          <Segmented
            label="Merchant"
            testId="persona-switcher"
            value={demo?.activeMerchantId ?? null}
            onChange={(id) => actions.switchMerchant(id)}
            options={PERSONAS}
          />
          <Button variant="outline" onClick={() => actions.reset()} data-testid="reset-demo" className="px-3">
            <RotateCcw {...ICON} size={13} aria-hidden /> <span className="hidden sm:inline">Reset demo</span>
            <span className="sm:hidden">Reset</span>
          </Button>
        </div>
      </div>
    </header>
  );
}
