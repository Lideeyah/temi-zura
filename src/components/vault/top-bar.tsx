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

function RailPill() {
  const configured = useRailConfigured();
  const tone = configured ? "steel" : "neutral";
  return (
    <Badge tone={tone} data-testid="rail-pill">
      <StatusDot tone={tone} />
      {configured === null ? "Rail · checking" : configured ? "Paystack · test mode" : "Rail off · seeded path"}
    </Badge>
  );
}

export function VaultTopBar() {
  const demo = useDemo();
  return (
    <header className="sticky top-0 z-30 border-b border-hairline bg-paper/92 backdrop-blur-sm">
      {/* Phone: wordmark and status on one line, controls beneath. Laptop: one line, everything but the wordmark at the far right. */}
      <div className="mx-auto grid max-w-5xl grid-cols-[auto_1fr] items-center gap-x-3 gap-y-2.5 px-4 py-3 sm:flex sm:h-16 sm:px-6 sm:py-0">
        {/* The wordmark is Tèmi, with the grave accent. Never Temi. */}
        <Link href="/" className="focus-ring -m-1 justify-self-start rounded-control p-1" aria-label="Tèmi home">
          <Wordmark />
        </Link>
        <div className="justify-self-end sm:ml-auto">
          <RailPill />
        </div>
        <div className="col-span-2 flex items-center gap-2">
          <span className="mr-1 hidden h-5 w-px bg-hairline-strong sm:block" aria-hidden />
          <div className="min-w-0 flex-1 sm:w-[13rem] sm:flex-none">
            <Segmented
              label="Merchant"
              testId="persona-switcher"
              value={demo?.activeMerchantId ?? null}
              onChange={(id) => actions.switchMerchant(id)}
              options={PERSONAS}
              stretch
            />
          </div>
          <Button variant="outline" onClick={() => actions.reset()} data-testid="reset-demo" className="shrink-0 px-3">
            <RotateCcw {...ICON} size={13} aria-hidden /> Reset demo
          </Button>
        </div>
      </div>
    </header>
  );
}
