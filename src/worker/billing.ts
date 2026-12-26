import { PRO_PLANS, type PaidPlanKey } from "../shared/entitlements";

const MAYAR_PAYMENT_CREATE_URL = "https://api.mayar.id/hl/v1/payment/create";
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isPaidPlanKey(value: unknown): value is PaidPlanKey {
  return value === "pro_yearly" || value === "pro_lifetime";
}

export function buildMayarCheckoutDescription(
  userId: string,
  plan: PaidPlanKey,
): string {
  const spec = PRO_PLANS[plan];
  return `${spec.title} [karatku:${plan}:${userId}]`;
}

export function parseKaratkuBillingTag(
  text: string | null | undefined,
): { plan: PaidPlanKey; userId: string } | null {
  if (!text) return null;
  const match = text.match(
    /\[karatku:(pro_yearly|pro_lifetime):([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\]/i,
  );
  if (!match) return null;
  const plan = match[1] as PaidPlanKey;
  const userId = match[2]!.toLowerCase();
  return { plan, userId };
}

export function computeNextPeriodEndIso(
  plan: PaidPlanKey,
  existingEndIso: string | null,
  now: Date = new Date(),
): string | null {
  if (plan === "pro_lifetime") return null;
  const existingMs = existingEndIso ? Date.parse(existingEndIso) : Number.NaN;
  const baseMs =
    Number.isFinite(existingMs) && existingMs > now.getTime()
      ? existingMs
      : now.getTime();
  return new Date(baseMs + 365 * 24 * 60 * 60 * 1000).toISOString();
}

export async function createMayarCheckoutLink(input: {
  apiKey: string;
  userId: string;
  email: string;
  plan: PaidPlanKey;
  redirectUrl: string;
  fetchImpl?: typeof fetch;
}): Promise<{ checkoutUrl: string; transactionId: string | null }> {
  const fetcher = input.fetchImpl ?? fetch;
  const spec = PRO_PLANS[input.plan];
  const expiredAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

  const response = await fetcher(MAYAR_PAYMENT_CREATE_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${input.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      name: input.email.split("@")[0] || "Pengguna Karatku",
      email: input.email,
      amount: spec.priceIdr,
      mobile: "080000000000",
      redirectUrl: input.redirectUrl,
      description: buildMayarCheckoutDescription(input.userId, input.plan),
      expiredAt,
    }),
  });

  const payload = (await response.json().catch(() => ({}))) as {
    statusCode?: number;
    messages?: string;
    data?: { id?: string; link?: string };
  };

  if (!response.ok || !payload.data?.link) {
    throw new Error(
      payload.messages ||
        `Gagal membuat tautan pembayaran (${response.status}).`,
    );
  }

  return {
    checkoutUrl: payload.data.link,
    transactionId: payload.data.id ?? null,
  };
}

export interface ParsedMayarWebhook {
  eventId: string;
  userId: string;
  plan: PaidPlanKey;
  amountIdr: number | null;
}

export function parseMayarPaidWebhook(
  body: Record<string, unknown>,
): ParsedMayarWebhook | null {
  const eventName = String(body.event ?? body.status ?? "").toLowerCase();
  const data = (body.data ?? body) as Record<string, unknown>;
  const dataStatus = String(data.status ?? "").toLowerCase();

  const isPaid =
    eventName === "payment.received" ||
    eventName === "payment.success" ||
    dataStatus === "paid" ||
    dataStatus === "success" ||
    dataStatus === "settled";
  if (!isPaid) return null;

  const extra = (data.extraData ?? {}) as Record<string, unknown>;
  const directUserId =
    typeof extra.userId === "string" && UUID_PATTERN.test(extra.userId)
      ? extra.userId.toLowerCase()
      : null;
  const directPlan = isPaidPlanKey(extra.plan) ? extra.plan : null;

  const fromTag = parseKaratkuBillingTag(
    String(
      data.productDescription ??
        data.description ??
        data.productName ??
        "",
    ),
  );

  const userId = directUserId ?? fromTag?.userId ?? null;
  const plan = directPlan ?? fromTag?.plan ?? null;
  if (!userId || !plan) return null;

  const rawId =
    data.transactionId ?? data.id ?? body.id ?? `${userId}:${plan}:${Date.now()}`;
  const amountVal = Number(data.amount ?? data.grossAmount ?? NaN);

  return {
    eventId: String(rawId),
    userId,
    plan,
    amountIdr: Number.isFinite(amountVal) && amountVal >= 0 ? Math.round(amountVal) : null,
  };
}

export async function activateSubscriptionInSupabase(input: {
  supabaseUrl: string;
  supabaseSecretKey: string;
  provider: string;
  eventId: string;
  userId: string;
  plan: PaidPlanKey;
  amountIdr: number | null;
  rawPayload: Record<string, unknown>;
  fetchImpl?: typeof fetch;
}): Promise<{ duplicate: boolean; currentPeriodEnd: string | null }> {
  const fetcher = input.fetchImpl ?? fetch;
  const headers = {
    apikey: input.supabaseSecretKey,
    Authorization: `Bearer ${input.supabaseSecretKey}`,
    "Content-Type": "application/json",
  };

  // Record idempotent payment event first
  const eventRes = await fetcher(`${input.supabaseUrl}/rest/v1/payment_events`, {
    method: "POST",
    headers: { ...headers, Prefer: "return=minimal" },
    body: JSON.stringify({
      provider: input.provider,
      event_id: input.eventId,
      user_id: input.userId,
      plan: input.plan,
      amount_idr: input.amountIdr,
      payload: input.rawPayload,
    }),
  });

  if (eventRes.status === 409) {
    return { duplicate: true, currentPeriodEnd: null };
  }
  if (!eventRes.ok) {
    const errText = await eventRes.text();
    if (errText.includes("23505")) {
      return { duplicate: true, currentPeriodEnd: null };
    }
    throw new Error(`Failed to log payment_event (${eventRes.status}): ${errText}`);
  }

  // Fetch existing subscription so pro_yearly extends cleanly from current_period_end
  let existingEnd: string | null = null;
  const existingRes = await fetcher(
    `${input.supabaseUrl}/rest/v1/subscriptions?user_id=eq.${encodeURIComponent(input.userId)}&select=plan,current_period_end&limit=1`,
    { headers },
  );
  if (existingRes.ok) {
    const existingRows = (await existingRes.json()) as Array<{
      plan?: string;
      current_period_end?: string | null;
    }>;
    const existing = existingRows[0];
    if (existing?.plan === "pro_lifetime") {
      return { duplicate: false, currentPeriodEnd: null };
    }
    existingEnd = existing?.current_period_end ?? null;
  }

  const nextPeriodEnd = computeNextPeriodEndIso(input.plan, existingEnd);

  const upsertRes = await fetcher(
    `${input.supabaseUrl}/rest/v1/subscriptions?on_conflict=user_id`,
    {
      method: "POST",
      headers: {
        ...headers,
        Prefer: "resolution=merge-duplicates,return=minimal",
      },
      body: JSON.stringify({
        user_id: input.userId,
        plan: input.plan,
        status: "active",
        current_period_end: nextPeriodEnd,
        provider: input.provider,
        provider_ref: input.eventId,
      }),
    },
  );
  if (!upsertRes.ok) {
    throw new Error(
      `Failed to activate subscription (${upsertRes.status}): ${await upsertRes.text()}`,
    );
  }

  return { duplicate: false, currentPeriodEnd: nextPeriodEnd };
}
