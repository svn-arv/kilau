import { describe, expect, it } from "vitest";
import {
  matchAlertToPrice,
  processDailyPriceAlerts,
  shouldTriggerAlert,
} from "./alerts";
import type { PriceSnapshotInsert } from "./prices";

const SAMPLE_ROWS: PriceSnapshotInsert[] = [
  {
    price_date: "2026-12-26",
    source: "antam",
    denomination_g: 1,
    sell_price_idr: 2_479_000,
    buyback_price_idr: 2_170_000,
  },
];

describe("price alerts", () => {
  it("matches alert source and denomination and evaluates thresholds with cooldown", () => {
    expect(
      matchAlertToPrice({ source: "antam", denomination_g: 1 }, SAMPLE_ROWS),
    ).toBe(2_170_000);

    const now = Date.parse("2026-12-26T10:00:00Z");
    expect(
      shouldTriggerAlert(
        {
          target_buyback_idr: 2_150_000,
          direction: "above",
          last_triggered_at: null,
        },
        2_170_000,
        now,
      ),
    ).toBe(true);

    // Cooldown within 24h blocks duplicate email
    expect(
      shouldTriggerAlert(
        {
          target_buyback_idr: 2_150_000,
          direction: "above",
          last_triggered_at: "2026-12-26T02:00:00Z",
        },
        2_170_000,
        now,
      ),
    ).toBe(false);
  });

  it("sends Resend email and records last_triggered_at when alert hits", async () => {
    const sentTo: string[] = [];
    const mockFetch: typeof fetch = async (input, init) => {
      const url = String(input);
      if (url.includes("/rest/v1/price_alerts?is_active=eq.true")) {
        return Response.json([
          {
            id: "al-1",
            user_id: "u1",
            source: "antam",
            denomination_g: 1,
            target_buyback_idr: 2_100_000,
            direction: "above",
            last_triggered_at: null,
          },
        ]);
      }
      if (url.includes("/rest/v1/users?id=eq.u1")) {
        return Response.json([{ email: "sari@example.com" }]);
      }
      if (url === "https://api.resend.com/emails") {
        const payload = JSON.parse(String(init?.body ?? "{}")) as {
          to: string[];
        };
        sentTo.push(...payload.to);
        return Response.json({ id: "mail-1" });
      }
      if (url.includes("/rest/v1/price_alerts?id=eq.al-1")) {
        return new Response(null, { status: 204 });
      }
      return new Response("unexpected", { status: 500 });
    };

    const result = await processDailyPriceAlerts({
      supabaseUrl: "https://example.supabase.co",
      supabaseSecretKey: "secret",
      resendApiKey: "re_test",
      rows: SAMPLE_ROWS,
      fetchImpl: mockFetch,
    });

    expect(result).toEqual({ checked: 1, triggered: 1 });
    expect(sentTo).toEqual(["sari@example.com"]);
  });
});
