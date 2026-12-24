import { describe, expect, it } from "vitest";
import {
  explainAssetValuation,
  getBrandPriceComparisons,
  resolveRef24kBuybackIdr,
  summarizePortfolio,
  type AssetRecord,
  type ValuationSettings,
} from "./portfolio";
import type { GoldPriceSnapshot } from "./gold";

const baseSettings: ValuationSettings = {
  defaultJewelryCutPct: 10,
  defaultNoReceiptCutPct: 20,
  zakatExcludeDailyWear: true,
  manual24kBuybackIdr: null,
};

const sampleSnapshots: GoldPriceSnapshot[] = [
  {
    source: "antam",
    denominationG: 5,
    sellPriceIdr: 9_400_000,
    buybackPriceIdr: 8_800_000,
  },
  {
    source: "antam",
    denominationG: 1,
    sellPriceIdr: 1_920_000,
    buybackPriceIdr: 1_760_000,
  },
  {
    source: "spot_xau_idr",
    denominationG: null,
    sellPriceIdr: 1_700_000,
    buybackPriceIdr: 1_650_000,
  },
];

describe("resolveRef24kBuybackIdr", () => {
  it("prefers manual override over synced snapshots", () => {
    expect(
      resolveRef24kBuybackIdr(sampleSnapshots, 1_800_000),
    ).toEqual({ valueIdr: 1_800_000, source: "manual" });
  });

  it("uses Antam 1g buyback when no manual override is set", () => {
    expect(resolveRef24kBuybackIdr(sampleSnapshots, null)).toEqual({
      valueIdr: 1_760_000,
      source: "antam",
    });
  });

  it("falls back to spot_xau_idr when Antam snapshot is absent", () => {
    const spotOnly = sampleSnapshots.filter((s) => s.source === "spot_xau_idr");
    expect(resolveRef24kBuybackIdr(spotOnly, null)).toEqual({
      valueIdr: 1_650_000,
      source: "spot_xau_idr",
    });
  });

  it("returns zero when no price source is available", () => {
    expect(resolveRef24kBuybackIdr([], null)).toEqual({
      valueIdr: 0,
      source: null,
    });
  });
});

describe("summarizePortfolio", () => {
  const assets: AssetRecord[] = [
    {
      id: "a1",
      category: "logam_mulia",
      name: "Antam CertiCard 5g",
      status: "owned",
      acquiredAt: "2024-01-10",
      purchasePriceIdr: 7_500_000,
      makingFeeIdr: 0,
      details: {
        brand: "antam",
        purityPct: 99.9,
        grossWeightG: 5,
        netGoldWeightG: 5,
        hasReceipt: true,
        shopBuybackCutPct: null,
        isDailyWear: false,
      },
      disposal: null,
    },
    {
      id: "a2",
      category: "perhiasan",
      name: "Cincin 18K",
      status: "owned",
      acquiredAt: "2025-01-10",
      purchasePriceIdr: 10_000_000,
      makingFeeIdr: 1_000_000,
      details: {
        brand: null,
        purityPct: 75,
        grossWeightG: 12,
        netGoldWeightG: 10,
        hasReceipt: true,
        shopBuybackCutPct: 10,
        isDailyWear: true,
      },
      disposal: null,
    },
    {
      id: "a3",
      category: "logam_mulia",
      name: "Antam Lama 1g",
      status: "sold",
      acquiredAt: "2023-05-01",
      purchasePriceIdr: 1_000_000,
      makingFeeIdr: 0,
      details: {
        brand: "antam",
        purityPct: 99.9,
        grossWeightG: 1,
        netGoldWeightG: 1,
        hasReceipt: true,
        shopBuybackCutPct: null,
        isDailyWear: false,
      },
      disposal: {
        disposalType: "sold",
        disposedAt: "2026-12-01",
        salePriceIdr: 1_700_000,
      },
    },
  ];

  it("separates active holdings from disposed items and calculates P&L and Zakat", () => {
    const summary = summarizePortfolio({
      assets,
      snapshots: sampleSnapshots,
      settings: baseSettings,
      asOfDate: "2026-12-23",
    });

    // a1 exact buyback = 8,800,000
    // a2 jewelry = 10 * 0.75 * 1,760,000 * 0.9 = 11,880,000
    expect(summary.refPriceSource).toBe("antam");
    expect(summary.ref24kBuybackIdr).toBe(1_760_000);
    expect(summary.activeCount).toBe(2);
    expect(summary.lmCount).toBe(1);
    expect(summary.jewelryCount).toBe(1);
    expect(summary.lmBuybackIdr).toBe(8_800_000);
    expect(summary.jewelryBuybackIdr).toBeCloseTo(11_880_000, 2);
    expect(summary.totalBuybackIdr).toBeCloseTo(20_680_000, 2);
    expect(summary.totalCostIdr).toBe(18_500_000);
    expect(summary.unrealizedPnlIdr).toBeCloseTo(2_180_000, 2);
    expect(summary.totalPhysicalGrams).toBe(15);
    expect(summary.totalPureGrams).toBeCloseTo(4.995 + 7.5, 4);
    // a3 realized P&L = 1,700,000 - 1,000,000 = 700,000
    expect(summary.realizedPnlIdr).toBe(700_000);
    // Zakat excludes daily wear a2 and sold a3 -> only a1 (4.995g)
    expect(summary.zakat.eligiblePureGrams).toBeCloseTo(4.995, 4);
    expect(summary.zakat.meetsNisab).toBe(false);
  });

  it("falls back to ref24k buyback per gram for LM without a matching brand snapshot", () => {
    const ubsOnly: AssetRecord[] = [
      {
        ...assets[0],
        id: "u1",
        details: {
          ...assets[0].details,
          brand: "ubs",
        },
      },
    ];

    const summary = summarizePortfolio({
      assets: ubsOnly,
      snapshots: sampleSnapshots,
      settings: baseSettings,
      asOfDate: "2026-12-23",
    });

    // Fallback: 5g * 1,760,000 * 0.999 = 8,791,200
    expect(summary.totalBuybackIdr).toBeCloseTo(5 * 0.999 * 1_760_000, 2);
  });
});

describe("getBrandPriceComparisons", () => {
  it("computes sell, buyback, spread, and match type per brand for a target weight", () => {
    const snaps: GoldPriceSnapshot[] = [
      { source: "galeri24", denominationG: 5, sellPriceIdr: 11_000_000, buybackPriceIdr: 10_450_000 },
      { source: "antam", denominationG: 1, sellPriceIdr: 2_400_000, buybackPriceIdr: 2_100_000 },
      { source: "antam", denominationG: 5, sellPriceIdr: 12_000_000, buybackPriceIdr: 10_500_000 },
      { source: "ubs", denominationG: 1, sellPriceIdr: 2_300_000, buybackPriceIdr: 2_100_000 },
      { source: "spot_xau_idr", denominationG: null, sellPriceIdr: 2_100_000, buybackPriceIdr: 2_000_000 },
    ];

    const rows = getBrandPriceComparisons(5, snaps);
    const antam = rows.find((r) => r.source === "antam");
    const ubs = rows.find((r) => r.source === "ubs");
    const spot = rows.find((r) => r.source === "spot_xau_idr");

    expect(antam).toEqual({
      source: "antam",
      sellValueIdr: 12_000_000,
      buybackValueIdr: 10_500_000,
      spreadIdr: 1_500_000,
      spreadPct: 12.5,
      matchType: "exact",
    });

    // UBS has no 5g or per-gram row, so scales from 1g row
    expect(ubs).toEqual({
      source: "ubs",
      sellValueIdr: 11_500_000,
      buybackValueIdr: 10_500_000,
      spreadIdr: 1_000_000,
      spreadPct: expect.closeTo((1_000_000 / 11_500_000) * 100, 2),
      matchType: "estimated_from_1g",
    });

    expect(spot).toEqual({
      source: "spot_xau_idr",
      sellValueIdr: 10_500_000,
      buybackValueIdr: 10_000_000,
      spreadIdr: 500_000,
      spreadPct: expect.closeTo((500_000 / 10_500_000) * 100, 2),
      matchType: "per_gram",
    });
  });

  it("returns empty array when weight is not positive", () => {
    expect(getBrandPriceComparisons(0, sampleSnapshots)).toEqual([]);
  });
});

describe("explainAssetValuation", () => {
  it("explains exact LM valuation with sell and buyback spread", () => {
    const explanation = explainAssetValuation({
      category: "logam_mulia",
      brand: "antam",
      purityPct: 99.9,
      grossWeightG: 5,
      netGoldWeightG: 5,
      hasReceipt: true,
      shopBuybackCutPct: null,
      snapshots: sampleSnapshots,
      ref24kBuybackIdr: 1_760_000,
      settings: baseSettings,
    });

    expect(explanation.mode).toBe("lm_exact");
    expect(explanation.estimatedBuybackIdr).toBe(8_800_000);
    expect(explanation.estimatedSellIdr).toBe(9_400_000);
    expect(explanation.spreadIdr).toBe(600_000);
    expect(explanation.pureGrams).toBeCloseTo(4.995, 4);
  });

  it("explains jewelry formula with haircut percentage", () => {
    const explanation = explainAssetValuation({
      category: "perhiasan",
      brand: null,
      purityPct: 75,
      grossWeightG: 12,
      netGoldWeightG: 10,
      hasReceipt: false,
      shopBuybackCutPct: 5,
      snapshots: sampleSnapshots,
      ref24kBuybackIdr: 1_760_000,
      settings: baseSettings,
    });

    expect(explanation.mode).toBe("jewelry");
    expect(explanation.cutPctApplied).toBe(20);
    expect(explanation.pureGrams).toBeCloseTo(7.5, 4);
    expect(explanation.grossMetalValueIdr).toBeCloseTo(13_200_000, 2);
    expect(explanation.estimatedBuybackIdr).toBeCloseTo(10_560_000, 2);
  });

  it("explains jewelry invoice basis with flat Rupiah cut", () => {
    const explanation = explainAssetValuation({
      category: "perhiasan",
      brand: null,
      purityPct: 75,
      grossWeightG: 3,
      netGoldWeightG: 3,
      hasReceipt: true,
      buybackBasis: "invoice",
      purchasePriceIdr: 2_000_000,
      shopBuybackCutPct: null,
      shopBuybackCutIdr: 100_000,
      snapshots: sampleSnapshots,
      ref24kBuybackIdr: 1_760_000,
      settings: baseSettings,
    });

    expect(explanation.mode).toBe("jewelry_invoice");
    expect(explanation.grossMetalValueIdr).toBe(2_000_000);
    expect(explanation.cutIdrApplied).toBe(100_000);
    expect(explanation.estimatedBuybackIdr).toBe(1_900_000);
  });

  it("uses default flat IDR cuts when item override is unset", () => {
    const withReceipt = explainAssetValuation({
      category: "perhiasan",
      brand: null,
      purityPct: 75,
      grossWeightG: 4,
      netGoldWeightG: 4,
      hasReceipt: true,
      shopBuybackCutPct: null,
      shopBuybackCutIdr: null,
      snapshots: sampleSnapshots,
      ref24kBuybackIdr: 2_000_000,
      settings: {
        ...baseSettings,
        defaultJewelryCutIdr: 120_000,
        defaultNoReceiptCutIdr: 400_000,
      },
    });
    expect(withReceipt.cutIdrApplied).toBe(120_000);
    expect(withReceipt.estimatedBuybackIdr).toBe(5_880_000);

    const noReceipt = explainAssetValuation({
      category: "perhiasan",
      brand: null,
      purityPct: 75,
      grossWeightG: 4,
      netGoldWeightG: 4,
      hasReceipt: false,
      shopBuybackCutPct: 5,
      shopBuybackCutIdr: 50_000,
      snapshots: sampleSnapshots,
      ref24kBuybackIdr: 2_000_000,
      settings: {
        ...baseSettings,
        defaultJewelryCutIdr: 120_000,
        defaultNoReceiptCutIdr: 400_000,
      },
    });
    expect(noReceipt.cutIdrApplied).toBe(400_000);
    expect(noReceipt.cutPctApplied).toBe(0);
    expect(noReceipt.estimatedBuybackIdr).toBe(5_600_000);
  });
});

