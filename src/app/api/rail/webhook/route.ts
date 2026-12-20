import { creditStore } from "@/lib/rail/server/credit-store";
import { secretKey } from "@/lib/rail/server/paystack";
import { handlePaystackWebhook } from "@/lib/rail/webhook";

export async function POST(request: Request) {
  // Read the raw bytes first: the signature covers them exactly as sent.
  const rawBody = new Uint8Array(await request.arrayBuffer());
  const result = await handlePaystackWebhook({
    rawBody,
    signature: request.headers.get("x-paystack-signature"),
    secret: secretKey(),
    store: creditStore,
  });
  return Response.json(result.body, { status: result.status });
}
