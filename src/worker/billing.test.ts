import { afterEach, describe, expect, it, vi } from "vitest";
import {
  activateSubscriptionInSupabase,
  buildMayarCheckoutDescription,
  computeNextPeriodEndIso,
  parseKaratkuBillingTag,
  parseMayarPaidWebhook,
} from "./billing";
import { app } from "./index";

afterEach(() => {
  vi.restoreAllMocks();
});

const USER_UUID = "11111111-2222-4333-8444-555555555555";

describe("billing helpers", () => {
  it("builds and parses karatku billing tag", () => {
    const desc = buildMayarCheckoutDescription(USER_UUID, "pro_lifetime");
    expect(parseKaratkuBillingTag(desc)).toEqual({
      plan: "pro_lifetime",
      userId: USER_UUID,
    });
    expect(parseKaratkuBillingTag("random text")).toBeNull();
  });

  it("extends active yearly period and returns null for lifetime", () => {
    const now = new Date("2026-12-26T00:00:00Z");
    expect(computeNextPeriodEndIso("pro_lifetime", null, now)).toBeNull();

    const extended = computeNextPeriodEndIso(
      "pro_yearly",
      "2027-02-01T00:00:00Z",
      now,
    );
    expect(extended?.startsWith("2028-02-01")).toBe(true);
  });

  it("parses paid Mayar webhook payload and ignores non-paid events", () => {
    expect(
      parseMayarPaidWebhook({
        event: "payment.received",
        data: {
          id: "tx-001",
          status: "paid",
          amount: 299000,
          productDescription: buildMayarCheckoutDescription(
            USER_UUID,
            "pro_lifetime",
          ),
        },
      }),
    ).toEqual({
      eventId: "tx-001",
      userId: USER_UUID,
      plan: "pro_lifetime",
      amountIdr: 299000,
    });

    expect(
      parseMayarPaidWebhook({
        event: "payment.reminder",
        data: { status: "pending" },
      }),
    ).toBeNull();
  });

  it("handles idempotent duplicate payment_events gracefully", async () => {
    const mockFetch: typeof fetch = async () =>
      new Response(JSON.stringify({ code: "23505" }), { status: 409 });

    const res = await activateSubscriptionInSupabase({
      supabaseUrl: "https://example.supabase.co",
      supabaseSecretKey: "secret",
      provider: "mayar",
      eventId: "tx-dup",
      userId: USER_UUID,
      plan: "pro_yearly",
      amountIdr: 149000,
      rawPayload: {},
      fetchImpl: mockFetch,
    });
    expect(res.duplicate).toBe(true);
  });
});

describe("Worker billing routes", () => {
  const baseEnv = {
    SUPABASE_URL: "https://example.supabase.co",
    SUPABASE_SECRET_KEY: "sb_secret_test",
    GOOGLE_CLIENT_ID: "",
    GOOGLE_CLIENT_SECRET: "",
    MAYAR_API_KEY: "mayar_key",
    MAYAR_WEBHOOK_TOKEN: "webhook_secret_123",
    RESEND_API_KEY: "",
  } as unknown as Env;

  it("POST /api/billing/checkout validates auth and returns Mayar URL", async () => {
    const unauth = await app.fetch(
      new Request("https://karatku.my.id/api/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan: "pro_lifetime" }),
      }),
      baseEnv,
    );
    expect(unauth.status).toBe(401);

    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith("/auth/v1/user")) {
        return Response.json({ id: USER_UUID, email: "budi@example.com" });
      }
      if (url.includes("api.mayar.id")) {
        return Response.json({
          data: { id: "pay-1", link: "https://mayar.id/pay/abc" },
        });
      }
      return new Response("unexpected", { status: 500 });
    });

    const ok = await app.fetch(
      new Request("https://karatku.my.id/api/billing/checkout", {
        method: "POST",
        headers: {
          Authorization: "Bearer jwt",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ plan: "pro_lifetime" }),
      }),
      baseEnv,
    );
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({
      ok: true,
      checkoutUrl: "https://mayar.id/pay/abc",
    });
  });

  it("POST /api/billing/webhook rejects invalid token and activates Pro on valid token", async () => {
    const bad = await app.fetch(
      new Request("https://karatku.my.id/api/billing/webhook", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-callback-token": "wrong",
        },
        body: JSON.stringify({}),
      }),
      baseEnv,
    );
    expect(bad.status).toBe(401);

    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("/rest/v1/payment_events")) {
        return new Response(null, { status: 201 });
      }
      if (url.includes("/rest/v1/subscriptions?user_id=")) {
        return Response.json([]);
      }
      if (url.includes("/rest/v1/subscriptions?on_conflict=user_id")) {
        return new Response(null, { status: 201 });
      }
      return new Response("unexpected", { status: 500 });
    });

    const ok = await app.fetch(
      new Request("https://karatku.my.id/api/billing/webhook", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-callback-token": "webhook_secret_123",
        },
        body: JSON.stringify({
          event: "payment.received",
          data: {
            id: "tx-999",
            status: "paid",
            amount: 299000,
            productDescription: buildMayarCheckoutDescription(
              USER_UUID,
              "pro_lifetime",
            ),
          },
        }),
      }),
      baseEnv,
    );
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({
      ok: true,
      duplicate: false,
      currentPeriodEnd: null,
    });
  });
});
