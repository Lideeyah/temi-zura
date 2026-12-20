"use client";

import { useEffect, useMemo, useState } from "react";
import { Crosshair, Loader2 } from "lucide-react";
import { FOREIGN_PLATE, SAMPLE_PLATES, type RegisteredAsset } from "@/lib/demo/seed";
import { shortHash } from "@/lib/hashing";
import { normaliseSerial, serialAssetId, type SerialCandidate } from "@/lib/plate";
import { cellForFix, checkFix, spatialLock } from "@/lib/spatial";
import { PlateReader } from "../register/plate-reader";
import { FixReadout, useBestFix } from "../register/property-track";
import { Button } from "../ui";

export type IdentityResult = { pass: true; detail: string } | { pass: false; error: string } | null;

const ALL_PLATES = [
  { ...SAMPLE_PLATES.chidi },
  { ...SAMPLE_PLATES["mama-tunde"] },
  { ...FOREIGN_PLATE },
];

function MachineryIdentity({ asset, onResult }: { asset: RegisteredAsset; onResult: (r: IdentityResult) => void }) {
  const [candidate, setCandidate] = useState<SerialCandidate | null>(null);
  const samples = useMemo(() => {
    const own = asset.serial ? ALL_PLATES.find((p) => normaliseSerial(p.serial) === normaliseSerial(asset.serial!)) : undefined;
    const rest = ALL_PLATES.filter((p) => p !== own);
    return (own ? [own, ...rest] : rest).map((p) => ({ src: p.src, label: p === own ? `${p.label} · this machine` : p.label }));
  }, [asset.serial]);

  useEffect(() => {
    if (!candidate) {
      onResult(null);
      return;
    }
    const observed = serialAssetId(candidate.token);
    onResult(
      observed === asset.assetId
        ? { pass: true, detail: `keccak256(${candidate.normalised}) = ${shortHash(observed, 10, 6)} matches the registered asset` }
        : { pass: false, error: `SpatialLockFailed(${shortHash(asset.assetId, 10, 6)}, ${shortHash(observed, 10, 6)})` },
    );
  }, [candidate, asset.assetId, onResult]);

  return (
    <div className="space-y-2">
      <p className="text-sm text-muted">Re-read the serial plate. It must hash to the registered asset exactly.</p>
      <PlateReader samples={samples} selected={candidate} onSelect={setCandidate} testIdPrefix="identity" />
    </div>
  );
}

function PropertyIdentity({ asset, onResult }: { asset: RegisteredAsset; onResult: (r: IdentityResult) => void }) {
  const { best, readings, watching, error, start, stop } = useBestFix();

  useEffect(() => {
    if (!best || watching) {
      onResult(null);
      return;
    }
    const fix = checkFix(best);
    if (!fix.ok) {
      onResult({ pass: false, error: fix.error });
      return;
    }
    const lock = spatialLock(asset.h3Index ?? "", cellForFix(best));
    onResult(lock.ok ? { pass: true, detail: `Standing in registered cell ${lock.cell}` } : { pass: false, error: lock.error });
  }, [best, watching, asset.h3Index, onResult]);

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted">
        Stand in the shop. The fix must resolve to registered cell <span className="num text-ink">{asset.h3Index}</span> exactly; a
        neighbouring cell fails.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button onClick={start} disabled={watching} data-testid="identity-locate">
          {watching ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Crosshair className="size-4" aria-hidden />}
          {watching ? "Watching position…" : "Check location"}
        </Button>
        {watching ? (
          <Button variant="secondary" onClick={stop}>
            Use best so far
          </Button>
        ) : null}
      </div>
      {error ? (
        <p className="num text-sm text-rust" role="alert">
          {error}
        </p>
      ) : null}
      <FixReadout fix={best} readings={readings} watching={watching} />
    </div>
  );
}

export function IdentityGate({ asset, onResult }: { asset: RegisteredAsset; onResult: (r: IdentityResult) => void }) {
  return asset.track === "machinery" ? (
    <MachineryIdentity key={asset.assetId} asset={asset} onResult={onResult} />
  ) : (
    <PropertyIdentity key={asset.assetId} asset={asset} onResult={onResult} />
  );
}
