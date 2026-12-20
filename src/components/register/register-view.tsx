"use client";

import { useState } from "react";
import { activeMerchant, useDemo } from "@/lib/demo/store";
import { Tabs } from "../ui/primitives";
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
    <div className="space-y-5">
      <p className="max-w-[62ch] text-[13px] leading-relaxed text-slate-strong">
        Registration fixes an identity that a future claim must reproduce exactly. Nothing leaves this device.
      </p>
      <Tabs
        label="Registration track"
        value={track}
        onChange={setTrack}
        tabs={[
          { id: "machinery", label: "Track A · Machinery", hint: "The camera reads the serial plate", testId: "track-machinery" },
          { id: "property", label: "Track B · Property", hint: "An H3 cell bound to the prepaid meter", testId: "track-property" },
        ]}
      />
      <div role="tabpanel" key={track} className="enter">
        {track === "machinery" ? <MachineryTrack demo={demo} merchant={merchant} /> : <PropertyTrack demo={demo} merchant={merchant} />}
      </div>
    </div>
  );
}
