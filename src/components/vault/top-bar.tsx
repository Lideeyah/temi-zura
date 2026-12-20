"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { RotateCcw } from "lucide-react";
import { Wordmark } from "../brand-mark";
import { cx } from "../ui";
import { actions, useDemo } from "@/lib/demo/store";
import type { MerchantId } from "@/lib/demo/seed";

const NAV = [
  { href: "/vault", label: "Vault" },
  { href: "/vault/register", label: "Register" },
  { href: "/vault/claim", label: "Claim" },
];

export function VaultTopBar() {
  const demo = useDemo();
  const pathname = usePathname();
  const ids: MerchantId[] = ["mama-tunde", "chidi"];

  return (
    <header className="sticky top-0 z-30 border-b border-hairline bg-paper/90 backdrop-blur-sm">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-6">
        <Link href="/" className="-m-1 rounded-control p-1" aria-label="Tèmi home">
          <Wordmark />
        </Link>
        <nav className="order-3 flex w-full gap-1 text-sm sm:order-none sm:w-auto" aria-label="Vault">
          {NAV.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cx(
                  "inline-flex min-h-10 items-center rounded-control px-3",
                  active ? "bg-ink/[0.06] font-medium text-ink" : "text-muted hover:text-ink",
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <div
            role="radiogroup"
            aria-label="Merchant"
            className="flex rounded-control border border-hairline bg-surface p-0.5"
            data-testid="persona-switcher"
          >
            {ids.map((id) => {
              const merchant = demo?.merchants[id];
              const active = demo?.activeMerchantId === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  disabled={!demo}
                  onClick={() => actions.switchMerchant(id)}
                  data-testid={`persona-${id}`}
                  className={cx(
                    "min-h-9 rounded-[6px] px-3 text-sm transition-colors",
                    active ? "bg-ink text-surface" : "text-muted hover:text-ink",
                  )}
                >
                  {merchant?.name ?? (id === "chidi" ? "Chidi" : "Mama Tunde")}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => actions.reset()}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-control border border-hairline bg-surface px-3 text-sm text-muted hover:border-ink/40 hover:text-ink"
            data-testid="reset-demo"
          >
            <RotateCcw className="size-3.5" aria-hidden /> Reset demo
          </button>
        </div>
      </div>
    </header>
  );
}
