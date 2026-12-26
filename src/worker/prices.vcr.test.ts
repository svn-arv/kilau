import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { createVcrFetch } from "../test/vcr";
import { fetchDailyPriceSnapshots } from "./prices";
import { summarizePortfolio } from "../shared/portfolio";

const CASSETTE_PATH = fileURLToPath(
  new URL("./__cassettes__/daily-gold-prices.json", import.meta.url),
);

describe("VCR live price feeds (Galeri 24 + Gold API + FX)", () => {
  it("parses real recorded vendor HTML and spot XAU/IDR feeds and values a jewelry asset", async () => {
    const vcr = createVcrFetch(CASSETTE_PATH);
    const result = await fetchDailyPriceSnapshots("2026-12-26", vcr.fetch);
    vcr.save();

    expect(vcr.getInteractionCount()).toBe(3);
    expect(result.errors).toEqual([]);
    expect(result.sources).toEqual(
      expect.arrayContaining(["galeri24", "antam", "ubs", "spot_xau_idr"]),
    );

    const antam1g = result.rows.find(
      (r) => r.source === "antam" && r.denomination_g === 1,
    );
    expect(antam1g).toBeDefined();
    expect(antam1g!.sell_price_idr).toBeGreaterThan(1_000_000);
    expect(antam1g!.buyback_price_idr).toBeGreaterThan(1_000_000);
    expect(antam1g!.sell_price_idr!).toBeGreaterThan(antam1g!.buyback_price_idr);

    const spot = result.rows.find((r) => r.source === "spot_xau_idr");
    expect(spot).toBeDefined();
    expect(spot!.buyback_price_idr).toBeGreaterThan(1_000_000);

    // End-to-end check: ensure a market-basis 17K bracelet never evaluates to Rp 0
    const snapshots = result.rows.map((row) => ({
      source: row.source,
      denominationG: row.denomination_g,
      sellPriceIdr: row.sell_price_idr,
      buybackPriceIdr: row.buyback_price_idr,
    }));

    const summary = summarizePortfolio({
      asOfDate: "2026-12-26",
      snapshots,
      settings: {
        defaultJewelryCutPct: 10,
        defaultNoReceiptCutPct: 20,
        zakatExcludeDailyWear: true,
        manual24kBuybackIdr: null,
      },
      assets: [
        {
          id: "bracelet-1",
          category: "perhiasan",
          name: "Gelang Cartier 17K",
          status: "owned",
          acquiredAt: "2026-12-26",
          purchasePriceIdr: 24_000_000,
          makingFeeIdr: 0,
          details: {
            brand: null,
            purityPct: 70,
            grossWeightG: 12.31,
            netGoldWeightG: 12.31,
            hasReceipt: true,
            buybackBasis: "market",
            shopBuybackCutPct: 10,
            isDailyWear: false,
          },
          disposal: null,
        },
      ],
    });

    expect(summary.refPriceSource).toBe("antam");
    expect(summary.ref24kBuybackIdr).toBe(antam1g!.buyback_price_idr);
    expect(summary.totalBuybackIdr).toBeGreaterThan(10_000_000);
  });
});
