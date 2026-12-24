import { describe, expect, it } from "vitest";
import {
  calculateJewelryValuation,
  calculateLmValuation,
  calculatePureGoldGrams,
  calculateUnrealizedPnl,
  calculateZakatEmas,
  formatGrams,
  formatIdr,
  getKaratLabelForPurity,
  getPurityPctForKarat,
} from "./gold";

describe("karat purity lookup", () => {
  it("maps Indonesian karat labels to purity percentages", () => {
    expect(getPurityPctForKarat("24K")).toBe(99.9);
    expect(getPurityPctForKarat("23K")).toBe(95.8);
    expect(getPurityPctForKarat("20K")).toBe(83.3);
    expect(getPurityPctForKarat("18K")).toBe(75);
    expect(getPurityPctForKarat("14K")).toBe(58.5);
    expect(getPurityPctForKarat("10K")).toBe(41.7);
    expect(getPurityPctForKarat("9K")).toBe(37.5);
  });

  it("returns undefined for unknown karat labels", () => {
    expect(getPurityPctForKarat("13K")).toBeUndefined();
  });

  it("maps known purity percentages back to karat labels", () => {
    expect(getKaratLabelForPurity(99.9)).toBe("24K");
    expect(getKaratLabelForPurity(70)).toBe("17K");
    expect(getKaratLabelForPurity(75)).toBe("18K");
    expect(getKaratLabelForPurity(58.5)).toBe("14K");
    expect(getKaratLabelForPurity(61.2)).toBeUndefined();
  });
});

describe("calculatePureGoldGrams", () => {
  it("computes 24K equivalent pure gold weight", () => {
    expect(calculatePureGoldGrams(10, 75)).toBeCloseTo(7.5, 4);
    expect(calculatePureGoldGrams(5, 99.9)).toBeCloseTo(4.995, 4);
  });
});

describe("calculateLmValuation", () => {
  const snapshots = [
    {
      source: "antam" as const,
      denominationG: 1,
      sellPriceIdr: 1_900_000,
      buybackPriceIdr: 1_750_000,
    },
    {
      source: "antam" as const,
      denominationG: 5,
      sellPriceIdr: 9_250_000,
      buybackPriceIdr: 8_750_000,
    },
    {
      source: "antam" as const,
      denominationG: null,
      sellPriceIdr: 1_850_000,
      buybackPriceIdr: 1_720_000,
    },
  ];

  it("uses exact brand and denomination buyback and sell prices when present", () => {
    expect(
      calculateLmValuation({
        brand: "antam",
        netGoldWeightG: 5,
        snapshots,
      }),
    ).toEqual({
      buybackValueIdr: 8_750_000,
      sellValueIdr: 9_250_000,
      usedExactDenomination: true,
    });
  });

  it("falls back to per-gram brand price when denomination snapshot is missing", () => {
    expect(
      calculateLmValuation({
        brand: "antam",
        netGoldWeightG: 3,
        snapshots,
      }),
    ).toEqual({
      buybackValueIdr: 5_160_000,
      sellValueIdr: 5_550_000,
      usedExactDenomination: false,
    });
  });

  it("returns null when no matching brand snapshot exists", () => {
    expect(
      calculateLmValuation({
        brand: "ubs",
        netGoldWeightG: 1,
        snapshots,
      }),
    ).toBeNull();
  });
});

describe("calculateJewelryValuation", () => {
  it("prices only net gold weight and applies default 10% cut with receipt", () => {
    const result = calculateJewelryValuation({
      grossWeightG: 12,
      netGoldWeightG: 10,
      purityPct: 75,
      ref24kBuybackIdr: 1_700_000,
      hasReceipt: true,
    });

    expect(result.cutPctApplied).toBe(10);
    expect(result.estimatedBuybackIdr).toBeCloseTo(11_475_000, 2);
  });

  it("uses item shopBuybackCutPct over default when receipt exists", () => {
    const result = calculateJewelryValuation({
      grossWeightG: 10,
      netGoldWeightG: 10,
      purityPct: 75,
      ref24kBuybackIdr: 1_700_000,
      hasReceipt: true,
      shopBuybackCutPct: 5,
    });

    expect(result.cutPctApplied).toBe(5);
    expect(result.estimatedBuybackIdr).toBeCloseTo(12_112_500, 2);
  });

  it("applies default 20% melt cut when receipt is missing", () => {
    const result = calculateJewelryValuation({
      grossWeightG: 12,
      netGoldWeightG: 10,
      purityPct: 75,
      ref24kBuybackIdr: 1_700_000,
      hasReceipt: false,
      shopBuybackCutPct: 5,
    });

    expect(result.cutPctApplied).toBe(20);
    expect(result.estimatedBuybackIdr).toBeCloseTo(10_200_000, 2);
  });

  it("subtracts flat shopBuybackCutIdr when receipt exists", () => {
    const result = calculateJewelryValuation({
      grossWeightG: 3,
      netGoldWeightG: 3,
      purityPct: 75,
      ref24kBuybackIdr: 2_000_000,
      hasReceipt: true,
      shopBuybackCutIdr: 150_000,
    });

    expect(result.cutIdrApplied).toBe(150_000);
    expect(result.cutPctApplied).toBe(0);
    expect(result.estimatedBuybackIdr).toBeCloseTo(4_350_000, 2);
  });

  it("uses invoice purchase price when buybackBasis is invoice", () => {
    const result = calculateJewelryValuation({
      grossWeightG: 3,
      netGoldWeightG: 3,
      purityPct: 75,
      ref24kBuybackIdr: 2_156_000,
      hasReceipt: true,
      buybackBasis: "invoice",
      purchasePriceIdr: 2_000_000,
      shopBuybackCutPct: 2,
    });

    expect(result.baseValueIdr).toBe(2_000_000);
    expect(result.cutPctApplied).toBe(2);
    expect(result.estimatedBuybackIdr).toBe(1_960_000);
  });

  it("clamps flat Rupiah invoice cut at zero", () => {
    const result = calculateJewelryValuation({
      grossWeightG: 1,
      netGoldWeightG: 1,
      purityPct: 75,
      ref24kBuybackIdr: 2_000_000,
      hasReceipt: true,
      buybackBasis: "invoice",
      purchasePriceIdr: 100_000,
      shopBuybackCutIdr: 250_000,
    });

    expect(result.estimatedBuybackIdr).toBe(0);
  });
});

describe("calculateUnrealizedPnl", () => {
  it("compares estimated buyback against purchase price plus making fee", () => {
    const pnl = calculateUnrealizedPnl({
      estimatedBuybackIdr: 11_000_000,
      purchasePriceIdr: 9_000_000,
      makingFeeIdr: 1_000_000,
    });

    expect(pnl.totalCostIdr).toBe(10_000_000);
    expect(pnl.pnlIdr).toBe(1_000_000);
    expect(pnl.pnlPct).toBeCloseTo(10, 4);
  });

  it("returns 0% when total cost is zero", () => {
    expect(
      calculateUnrealizedPnl({
        estimatedBuybackIdr: 500_000,
        purchasePriceIdr: 0,
        makingFeeIdr: 0,
      }).pnlPct,
    ).toBe(0);
  });
});

describe("calculateZakatEmas", () => {
  const ref24kBuybackIdr = 1_700_000;

  it("excludes daily-wear jewelry by default and checks 1-year haul and 85g nisab", () => {
    const result = calculateZakatEmas({
      asOfDate: "2026-12-22",
      ref24kBuybackIdr,
      excludeDailyWear: true,
      items: [
        {
          netGoldWeightG: 100,
          purityPct: 99.9,
          acquiredAt: "2025-12-22",
          isDailyWear: false,
        },
        {
          netGoldWeightG: 20,
          purityPct: 75,
          acquiredAt: "2024-01-01",
          isDailyWear: true,
        },
        {
          netGoldWeightG: 10,
          purityPct: 99.9,
          acquiredAt: "2026-06-01",
          isDailyWear: false,
        },
      ],
    });

    expect(result.eligiblePureGrams).toBeCloseTo(99.9, 4);
    expect(result.meetsNisab).toBe(true);
    expect(result.zakatDueGrams).toBeCloseTo(2.4975, 4);
    expect(result.zakatDueIdr).toBeCloseTo(4_245_750, 2);
  });

  it("includes daily-wear jewelry when excludeDailyWear is false", () => {
    const result = calculateZakatEmas({
      asOfDate: "2026-12-22",
      ref24kBuybackIdr,
      excludeDailyWear: false,
      items: [
        {
          netGoldWeightG: 80,
          purityPct: 100,
          acquiredAt: "2025-01-01",
          isDailyWear: false,
        },
        {
          netGoldWeightG: 20,
          purityPct: 75,
          acquiredAt: "2025-01-01",
          isDailyWear: true,
        },
      ],
    });

    expect(result.eligiblePureGrams).toBeCloseTo(95, 4);
    expect(result.meetsNisab).toBe(true);
    expect(result.zakatDueGrams).toBeCloseTo(2.375, 4);
  });

  it("reports zero zakat due below 85g nisab", () => {
    const result = calculateZakatEmas({
      asOfDate: "2026-12-22",
      ref24kBuybackIdr,
      excludeDailyWear: true,
      items: [
        {
          netGoldWeightG: 50,
          purityPct: 99.9,
          acquiredAt: "2024-05-01",
          isDailyWear: false,
        },
      ],
    });

    expect(result.meetsNisab).toBe(false);
    expect(result.nisabProgressPct).toBeCloseTo((49.95 / 85) * 100, 3);
    expect(result.zakatDueGrams).toBe(0);
    expect(result.zakatDueIdr).toBe(0);
  });
});

describe("Indonesian formatters", () => {
  it("formats IDR currency without decimals", () => {
    const formatted = formatIdr(1_250_000);
    expect(formatted.replace(/\u00a0/g, " ")).toBe("Rp 1.250.000");
  });

  it("formats gram weights with Indonesian decimal separator", () => {
    expect(formatGrams(5.25)).toBe("5,25 g");
    expect(formatGrams(10)).toBe("10 g");
  });
});
