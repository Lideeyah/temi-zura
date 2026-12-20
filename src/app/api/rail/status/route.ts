import { connection } from "next/server";
import { railConfigured } from "@/lib/rail/server/paystack";

export async function GET() {
  await connection();
  return Response.json({ ok: true, configured: railConfigured(), mode: "test" });
}
