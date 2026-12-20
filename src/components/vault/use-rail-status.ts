"use client";

import { useEffect, useState } from "react";

let pending: Promise<boolean> | null = null;

/** Whether this deployment has a Paystack key. Asked once per page load. */
export function useRailConfigured(): boolean | null {
  const [configured, setConfigured] = useState<boolean | null>(null);
  useEffect(() => {
    let cancelled = false;
    pending ??= fetch("/api/rail/status")
      .then((r) => r.json() as Promise<{ configured?: boolean }>)
      .then((b) => Boolean(b.configured))
      .catch(() => false);
    void pending.then((value) => {
      if (!cancelled) setConfigured(value);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  return configured;
}
