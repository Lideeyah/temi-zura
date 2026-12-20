"use client";

import Link from "next/link";
import { RotateCcw } from "lucide-react";
import { Wordmark } from "../brand-mark";
import { Button, ICON, Segmented } from "../ui/primitives";
import { actions, useDemo } from "@/lib/demo/store";
import type { MerchantId } from "@/lib/demo/seed";

const PERSONAS: { id: MerchantId; label: string; testId: string }[] = [
  { id: "mama-tunde", label: "Mama Tunde", testId: "persona-mama-tunde" },
  { id: "chidi", label: "Chidi", testId: "persona-chidi" },
];

export function VaultTopBar() {
  const demo = useDemo();
  return (
    <header className="sticky top-0 z-30 border-b border-hairline bg-paper/92 backdrop-blur-sm">
      {/* Phone: wordmark, then the controls beneath. Laptop: one line, the controls at the far right. */}
      <div className="mx-auto grid max-w-5xl grid-cols-[auto_1fr] items-center gap-x-3 gap-y-2.5 px-4 py-3 sm:flex sm:h-16 sm:px-6 sm:py-0">
        {/* The wordmark is Tèmi, with the grave accent. Never Temi. */}
        <Link href="/" className="focus-ring -m-1 justify-self-start rounded-control p-1" aria-label="Tèmi home">
          <Wordmark />
        </Link>
        <div className="col-span-2 flex items-center gap-2 sm:ml-auto">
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
