import { SEED_POOL_KOBO } from "../constants";
import { nairaToKobo as n } from "../format";
import { serialAssetId } from "../plate";
import { splitDeposit, type Asset, type MerchantBook, type PoolBook } from "../settlement";
import type { JurisdictionCode } from "../regions";

export type MerchantId = "mama-tunde" | "chidi";

export interface RegisteredAsset extends Asset {
  registeredAt: string;
  /** Machinery: the serial as read off the plate. */
  serial?: string;
  /** Property: the H3 cell and prepaid meter. */
  h3Index?: string;
  meterNumber?: string;
  fixAccuracy?: number;
  /** Bundled plate image that reads to this serial, for devices without a camera. */
  samplePlate?: string;
}

/** One deposit in flight: an account number Paystack issued for this amount only. It expires. */
export interface PendingDeposit {
  reference: string;
  amount: number;
  accountNumber: string;
  accountName: string;
  bankName: string;
  expiresAt: string;
  requestedAt: string;
}

export interface Merchant {
  id: MerchantId;
  name: string;
  market: string;
  trade: string;
  phone: { jurisdiction: JurisdictionCode; national: string };
  /** Sent to Paystack with each deposit charge. */
  email: string;
  book: Omit<MerchantBook, "assets"> & { assets: RegisteredAsset[] };
  pendingDeposit?: PendingDeposit;
}

export type LedgerKind = "deposit" | "registration" | "sweep" | "settlement" | "withdrawal";
export type LedgerStatus = "ok" | "refused" | "pending";

export interface LedgerEntry {
  id: string;
  at: string;
  merchantId: MerchantId;
  kind: LedgerKind;
  status: LedgerStatus;
  title: string;
  detail?: string;
  /** Gross amount the row is about, kobo. */
  amount?: number;
  tier1Delta?: number;
  tier2Delta?: number;
  fee?: number;
  reference?: string;
  hash?: string;
}

export interface DemoState {
  version: 1;
  activeMerchantId: MerchantId;
  merchants: Record<MerchantId, Merchant>;
  pool: PoolBook;
  ledger: LedgerEntry[];
  /** Paystack references already credited. A reference is credited once. */
  creditedReferences: string[];
}

export const SAMPLE_PLATES: Record<MerchantId, { src: string; serial: string; label: string }> = {
  "mama-tunde": { src: "/samples/plate-sewing-machine.svg", serial: "JK8700D21453", label: "Sewing machine plate" },
  chidi: { src: "/samples/plate-generator.svg", serial: "SM5K24070051", label: "Generator plate" },
};

/** A plate from a different machine, for demonstrating a refused identity. */
export const FOREIGN_PLATE = { src: "/samples/plate-foreign.svg", serial: "SM5K24070058", label: "A different generator" };

function monthly(start: string, count: number): string[] {
  const [y, m, d] = start.split("-").map(Number);
  return Array.from({ length: count }, (_, i) => {
    const date = new Date(Date.UTC(y, m - 1 + i, d, 9, 30 + i, 0));
    return date.toISOString();
  });
}

function seedDeposits(merchantId: MerchantId, dates: string[], amount: number, prefix: string): LedgerEntry[] {
  const split = splitDeposit(amount);
  return dates.map((at, i) => ({
    id: `${merchantId}-dep-${i}`,
    at,
    merchantId,
    kind: "deposit",
    status: "ok",
    title: "Deposit split 85/15",
    detail: "Transfer received",
    amount,
    tier1Delta: split.tier1,
    tier2Delta: split.tier2,
    fee: 0,
    reference: `${prefix}-${String(i + 1).padStart(3, "0")}`,
  }));
}

export function seedState(): DemoState {
  const mamaPlate = SAMPLE_PLATES["mama-tunde"];
  const chidiPlate = SAMPLE_PLATES.chidi;
  const mamaDates = monthly("2026-05-28", 7);
  const chidiDates = monthly("2026-08-15", 4);

  const mamaAsset: RegisteredAsset = {
    assetId: serialAssetId(mamaPlate.serial),
    track: "machinery",
    label: "Industrial sewing machine",
    declaredValue: n(1_200_000),
    registeredAt: mamaDates[0],
    serial: mamaPlate.serial,
    samplePlate: mamaPlate.src,
  };
  const chidiAsset: RegisteredAsset = {
    assetId: serialAssetId(chidiPlate.serial),
    track: "machinery",
    label: "Sumec 5kVA generator",
    declaredValue: n(3_500_000),
    registeredAt: chidiDates[0],
    serial: chidiPlate.serial,
    samplePlate: chidiPlate.src,
  };

  const registration = (m: MerchantId, a: RegisteredAsset): LedgerEntry => ({
    id: `${m}-reg-0`,
    at: new Date(Date.parse(a.registeredAt) - 60_000).toISOString(),
    merchantId: m,
    kind: "registration",
    status: "ok",
    title: `Registered ${a.label}`,
    detail: `Serial plate read · ${a.serial}`,
    hash: a.assetId,
  });

  const ledger = [
    registration("mama-tunde", mamaAsset),
    ...seedDeposits("mama-tunde", mamaDates, n(100_000), "TMI-BLG"),
    registration("chidi", chidiAsset),
    ...seedDeposits("chidi", chidiDates, n(100_000), "TMI-ALB"),
  ].sort((a, b) => b.at.localeCompare(a.at));

  return {
    version: 1,
    activeMerchantId: "mama-tunde",
    merchants: {
      "mama-tunde": {
        id: "mama-tunde",
        name: "Mama Tunde",
        market: "Balogun Market",
        trade: "Tailoring",
        phone: { jurisdiction: "NG", national: "8034127765" },
        email: "mama-tunde@example.com",
        book: {
          tier1: n(595_000),
          tier2Contributed: n(105_000),
          lifetimeDeposits: n(700_000),
          lifetimeTier2Drawn: 0,
          assets: [mamaAsset],
        },
      },
      chidi: {
        id: "chidi",
        name: "Chidi",
        market: "Alaba International",
        trade: "Electronics",
        phone: { jurisdiction: "NG", national: "8065590213" },
        email: "chidi@example.com",
        book: {
          tier1: n(340_000),
          tier2Contributed: n(60_000),
          lifetimeDeposits: n(400_000),
          lifetimeTier2Drawn: 0,
          assets: [chidiAsset],
        },
      },
    },
    pool: { balance: SEED_POOL_KOBO, feesCollected: 0 },
    ledger,
    creditedReferences: [],
  };
}
