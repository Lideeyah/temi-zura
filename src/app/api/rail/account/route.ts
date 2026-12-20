import { jsonError, paystack, RailError } from "@/lib/rail/server/paystack";
import type { AccountResponse } from "@/lib/rail/types";

interface Customer {
  id: number;
  customer_code: string;
  dedicated_account?: DedicatedAccount | null;
}

interface DedicatedAccount {
  account_number?: string | null;
  account_name?: string | null;
  bank?: { name?: string | null } | null;
  assigned?: boolean;
}

function toResponse(customerCode: string, account: DedicatedAccount | null | undefined): AccountResponse & { customerId?: number } {
  if (account?.account_number) {
    return {
      ok: true,
      status: "assigned",
      customerCode,
      accountNumber: account.account_number,
      bankName: account.bank?.name ?? undefined,
      accountName: account.account_name ?? undefined,
    };
  }
  return { ok: true, status: "pending", customerCode };
}

/** Create a Paystack customer, then request a dedicated virtual account on the test bank. */
export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as {
      merchantId?: string;
      firstName?: string;
      lastName?: string;
      phone?: string;
    } | null;
    if (!body?.merchantId || !body.firstName || !body.phone || !/^\+234\d{10}$/.test(body.phone)) {
      throw new RailError("InvalidAccountRequest", "A merchant, a name and a +234 phone number with 10 digits are required.", 400);
    }

    const customer = await paystack<Customer>("/customer", {
      method: "POST",
      body: {
        email: `${body.merchantId}.${Date.now().toString(36)}@example.com`,
        first_name: body.firstName,
        last_name: body.lastName || "Tèmi",
        phone: body.phone,
        metadata: { merchantId: body.merchantId, source: "temi-sandbox" },
      },
    });

    let account: DedicatedAccount | null = null;
    try {
      account = await paystack<DedicatedAccount>("/dedicated_account", {
        method: "POST",
        body: { customer: customer.customer_code, preferred_bank: "test-bank" },
      });
    } catch (error) {
      // Assignment can be asynchronous. A request accepted but not yet assigned is pending, not failed.
      if (!(error instanceof RailError) || !/progress|pending|processing/i.test(error.message)) throw error;
    }

    return Response.json({ ...toResponse(customer.customer_code, account), customerId: customer.id });
  } catch (error) {
    return jsonError(error);
  }
}

/** Poll a pending assignment. */
export async function GET(request: Request) {
  try {
    const code = new URL(request.url).searchParams.get("customer");
    if (!code || !/^CUS_[a-z0-9]+$/i.test(code)) {
      throw new RailError("InvalidCustomer", "A Paystack customer code is required.", 400);
    }
    const customer = await paystack<Customer & { dedicated_accounts?: DedicatedAccount[] }>(`/customer/${code}`);
    const account = customer.dedicated_account ?? customer.dedicated_accounts?.find((a) => a.account_number) ?? null;
    return Response.json({ ...toResponse(customer.customer_code, account), customerId: customer.id });
  } catch (error) {
    return jsonError(error);
  }
}
