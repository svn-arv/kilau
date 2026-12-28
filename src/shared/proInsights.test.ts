import { describe, expect, it } from "vitest";
import type { GoldPriceSnapshot } from "./gold";
import {
  summarizePortfolio,
  type AssetRecord,
  type ValuationSettings,
} from "./portfolio";
import {
  computeVaultAnalytics,
  computeVaultHealthScore,
  optimizeLiquidation,
  projectPortfolioScenario,
} from "./proInsights";

const SETTINGS: ValuationSettings = {
  defaultJewelryCutPct: 15,
  defaultNoReceiptCutPct: 25,
  zakatExcludeDailyWear: true,
  manual24kBuybackIdr: null,
};

const SNAPSHOTS: GoldPriceSnapshot[] = [
  {
    source: "antam",
    denominationG: null,
    sellPriceIdr: 2_100_000,
    buybackPriceIdr: 2_000_000,
  },
  {
    source: "ubs",
    denominationG: null,
    sellPriceIdr: 2_050_000,
    buybackPriceIdr: 1_900_000,
  },
];

const ASSETS: AssetRecord[] = [
  {
    id: "bar-antam-5g",
    category: "logam_mulia",
    name: "Antam 5g",
    status: "owned",
    acquiredAt: "2024-01-10",
    purchasePriceIdr: 8_500_000,
    makingFeeIdr: 0,
    details: {
      brand: "antam",
      purityPct: 99.99,
      grossWeightG: 5,
      netGoldWeightG: 5,
      hasReceipt: true,
      shopBuybackCutPct: null,
      isDailyWear: false,
    },
    disposal: null,
  },
  {
    id: "ring-18k",
    category: "perhiasan",
    name: "Cincin 18K Tanpa Surat",
    status: "owned",
    acquiredAt: "2025-05-01",
    purchasePriceIdr: 10_000_000,
    makingFeeIdr: 500_000,
    details: {
      brand: null,
      purityPct: 75,
      grossWeightG: 6,
      netGoldWeightG: 6,
      hasReceipt: false,
      shopBuybackCutPct: null,
      isDailyWear: false,
    },
    disposal: null,
  },
  {
    id: "pawned-bar",
    category: "logam_mulia",
    name: "UBS 2g Digadai",
    status: "pawned",
    acquiredAt: "2025-01-01",
    purchasePriceIdr: 3_600_000,
    makingFeeIdr: 0,
    details: {
      brand: "ubs",
      purityPct: 99.99,
      grossWeightG: 2,
      netGoldWeightG: 2,
      hasReceipt: true,
      shopBuybackCutPct: null,
      isDailyWear: false,
    },
    disposal: null,
  },
];

describe("computeVaultHealthScore", () => {
  it("scores guest without receipts/PIN low and pro with full hygiene 100", () => {
    const guest = computeVaultHealthScore({
      isGuest: true,
      isPro: false,
      activeCount: 2,
      missingReceiptCount: 2,
      assignedLocationCount: 0,
      hasPin: false,
      privacyModeDefault: false,
    });
    expect(guest.score).toBe(0);
    expect(guest.level).toBe("low");

    const proFull = computeVaultHealthScore({
      isGuest: false,
      isPro: true,
      activeCount: 4,
      missingReceiptCount: 0,
      assignedLocationCount: 3,
      hasPin: true,
      privacyModeDefault: true,
    });
    expect(proFull.score).toBe(100);
    expect(proFull.level).toBe("strong");
    expect(proFull.checks.every((c) => c.passed)).toBe(true);
  });
});

describe("computeVaultAnalytics & projectPortfolioScenario", () => {
  it("computes DCA average cost, hidden spread drag, converging break-even, and what-if", () => {
    const summary = summarizePortfolio({
      assets: ASSETS,
      snapshots: SNAPSHOTS,
      settings: SETTINGS,
      asOfDate: "2026-12-27",
    });

    const analytics = computeVaultAnalytics({
      assets: ASSETS,
      snapshots: SNAPSHOTS,
      summary,
      settings: SETTINGS,
    });

    expect(analytics.avgCostPerPureGramIdr).toBeGreaterThan(0);
    expect(analytics.spreadDragIdr).toBeGreaterThan(0);
    expect(analytics.brandBreakdown.length).toBeGreaterThanOrEqual(3);
    expect(analytics.breakEven24kIdr).not.toBeNull();

    const up30 = projectPortfolioScenario({
      assets: ASSETS,
      snapshots: SNAPSHOTS,
      summary,
      settings: SETTINGS,
      pctChange: 30,
    });
    expect(up30.projectedBuybackIdr).toBeGreaterThan(summary.totalBuybackIdr);
    expect(up30.projectedRef24kIdr).toBeCloseTo(summary.ref24kBuybackIdr * 1.3, 0);
  });
});

describe("optimizeLiquidation", () => {
  it("excludes pawned assets, prefers low-haircut bars on min_loss, and reports haircut savings", () => {
    const plan = optimizeLiquidation({
      assets: ASSETS,
      targetIdr: 6_000_000,
      strategy: "min_loss",
      snapshots: SNAPSHOTS,
      ref24kBuybackIdr: 2_000_000,
      settings: SETTINGS,
    });

    // Only owned assets (Antam 5g & Ring 18K) are sellable
    expect(plan.sellableCount).toBe(2);
    expect(plan.selected.map((i) => i.asset.id)).toEqual(["bar-antam-5g"]);
    expect(plan.savedHaircutIdr).toBeGreaterThan(0);
  });

  it("prioritizes jewelry on keep_bars strategy", () => {
    const plan = optimizeLiquidation({
      assets: ASSETS,
      targetIdr: 5_000_000,
      strategy: "keep_bars",
      snapshots: SNAPSHOTS,
      ref24kBuybackIdr: 2_000_000,
      settings: SETTINGS,
    });

    expect(plan.selected.map((i) => i.asset.id)).toEqual(["ring-18k"]);
  });

  it("reports shortfall when target exceeds total owned gold value", () => {
    const plan = optimizeLiquidation({
      assets: ASSETS,
      targetIdr: 50_000_000,
      strategy: "min_loss",
      snapshots: SNAPSHOTS,
      ref24kBuybackIdr: 2_000_000,
      settings: SETTINGS,
    });

    expect(plan.shortfallIdr).toBeGreaterThan(0);
    expect(plan.selected.length).toBe(2);
  });
});
