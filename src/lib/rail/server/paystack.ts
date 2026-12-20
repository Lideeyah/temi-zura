/**
 * Server-side Paystack client. The secret key is read from the environment on
 * every call and never leaves the server.
 */

const BASE = "https://api.paystack.co";

export class RailError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly httpStatus = 502,
  ) {
    super(message);
    this.name = code;
  }
}

export function secretKey(): string | undefined {
  const key = process.env.PAYSTACK_SECRET_KEY?.trim();
  return key ? key : undefined;
}

export function railConfigured(): boolean {
  return Boolean(secretKey());
}

interface PaystackEnvelope<T> {
  status: boolean;
  message: string;
  data: T;
}

export async function paystack<T>(path: string, init: { method?: "GET" | "POST"; body?: unknown } = {}): Promise<T> {
  const key = secretKey();
  if (!key) throw new RailError("RailNotConfigured", "PAYSTACK_SECRET_KEY is not set on this deployment.", 503);

  let response: Response;
  try {
    response = await fetch(`${BASE}${path}`, {
      method: init.method ?? "GET",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      cache: "no-store",
    });
  } catch {
    throw new RailError("RailUnreachable", "Paystack could not be reached.");
  }

  let envelope: PaystackEnvelope<T> | null = null;
  try {
    envelope = (await response.json()) as PaystackEnvelope<T>;
  } catch {
    // fall through
  }
  if (!response.ok || !envelope?.status) {
    throw new RailError("PaystackRejected", envelope?.message ?? `Paystack returned ${response.status}.`, response.status === 401 ? 503 : 502);
  }
  return envelope.data;
}

export function jsonError(error: unknown) {
  if (error instanceof RailError) {
    return Response.json({ ok: false, error: error.code, message: error.message }, { status: error.httpStatus });
  }
  return Response.json({ ok: false, error: "RailFailed", message: "The payments rail failed unexpectedly." }, { status: 500 });
}
