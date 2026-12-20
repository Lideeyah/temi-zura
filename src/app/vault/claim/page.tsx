import type { Metadata } from "next";
import { ClaimView } from "@/components/claim/claim-view";

export const metadata: Metadata = { title: "Claim · Tèmi" };

export default function ClaimPage() {
  return <ClaimView />;
}
