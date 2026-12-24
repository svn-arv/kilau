import {
  calculateJewelryValuation,
  calculateLmValuation,
  calculatePureGoldGrams,
  calculateUnrealizedPnl,
  calculateZakatEmas,
  type BuybackBasis,
  type GoldBrand,
  type GoldPriceSnapshot,
  type PriceSource,
  type ZakatEmasResult,
} from "./gold";

export type AssetCategory = "logam_mulia" | "perhiasan";
export type AssetStatus = "owned" | "pawned" | "sold" | "gifted";
export type JewelryType =
  | "cincin"
  | "kalung"
  | "gelang"
  | "anting"
  | "liontin"
  | "lainnya";
export type DocType = "item_photo" | "receipt" | "certificate";
export type DisposalType = "sold" | "gifted" | "lost";

export interface ValuationSettings {
  defaultJewelryCutPct: number;
  defaultJewelryCutIdr?: number | null;
  defaultNoReceiptCutPct: number;
  defaultNoReceiptCutIdr?: number | null;
  zakatExcludeDailyWear: boolean;
  manual24kBuybackIdr: number | null;
}

export interface GoldDetailsRecord {
  brand: GoldBrand | null;
  purityPct: number;
  grossWeightG: number;
  netGoldWeightG: number;
  hasReceipt: boolean;
  buybackBasis?: BuybackBasis;
  shopBuybackCutPct: number | null;
  shopBuybackCutIdr?: number | null;
  isDailyWear: boolean;
}

export interface DisposalRecord {
  disposalType: DisposalType;
  disposedAt: string;
  salePriceIdr: number;
}

export interface AssetRecord {
  id: string;
  category: AssetCategory;
  name: string;
  status: AssetStatus;
  acquiredAt: string;
  purchasePriceIdr: number;
  makingFeeIdr: number;
  details: GoldDetailsRecord;
  disposal: DisposalRecord | null;
}

export interface RefPriceResult {
  valueIdr: number;
  source: PriceSource | null;
}

export function resolveRef24kBuybackIdr(
  snapshots: GoldPriceSnapshot[],
  manualOverrideIdr: number | null,
): RefPriceResult {
  if (manualOverrideIdr && manualOverrideIdr > 0) {
    return { valueIdr: manualOverrideIdr, source: "manual" };
  }

  const antam1g = snapshots.find(
    (s) => s.source === "antam" && s.denominationG === 1,
  );
  if (antam1g) {
    return { valueIdr: antam1g.buybackPriceIdr, source: "antam" };
  }

  const antamPerGram = snapshots.find(
    (s) => s.source === "antam" && s.denominationG === null,
  );
  if (antamPerGram) {
    return { valueIdr: antamPerGram.buybackPriceIdr, source: "antam" };
  }

  const spot = snapshots.find(
    (s) => s.source === "spot_xau_idr" && s.denominationG === null,
  );
  if (spot) {
    return { valueIdr: spot.buybackPriceIdr, source: "spot_xau_idr" };
  }

  const anyPerGram = snapshots.find((s) => s.denominationG === null);
  if (anyPerGram) {
    return { valueIdr: anyPerGram.buybackPriceIdr, source: anyPerGram.source };
  }

  return { valueIdr: 0, source: null };
}

export function estimateAssetBuybackIdr(
  asset: AssetRecord,
  snapshots: GoldPriceSnapshot[],
  ref24kBuybackIdr: number,
  settings: ValuationSettings,
): number {
  const { details } = asset;

  if (asset.category === "logam_mulia") {
    if (details.brand) {
      const exactOrBrand = calculateLmValuation({
        brand: details.brand,
        netGoldWeightG: details.netGoldWeightG,
        snapshots,
      });
      if (exactOrBrand) {
        return exactOrBrand.buybackValueIdr;
      }
    }
    return (
      calculatePureGoldGrams(details.netGoldWeightG, details.purityPct) *
      ref24kBuybackIdr
    );
  }

  return calculateJewelryValuation({
    grossWeightG: details.grossWeightG,
    netGoldWeightG: details.netGoldWeightG,
    purityPct: details.purityPct,
    ref24kBuybackIdr,
    hasReceipt: details.hasReceipt,
    buybackBasis: details.buybackBasis,
    purchasePriceIdr: asset.purchasePriceIdr,
    shopBuybackCutPct: details.shopBuybackCutPct,
    shopBuybackCutIdr: details.shopBuybackCutIdr,
    defaultReceiptCutPct: settings.defaultJewelryCutPct,
    defaultReceiptCutIdr: settings.defaultJewelryCutIdr,
    defaultNoReceiptCutPct: settings.defaultNoReceiptCutPct,
    defaultNoReceiptCutIdr: settings.defaultNoReceiptCutIdr,
  }).estimatedBuybackIdr;
}

export interface PortfolioSummary {
  ref24kBuybackIdr: number;
  refPriceSource: PriceSource | null;
  activeCount: number;
  lmCount: number;
  jewelryCount: number;
  lmBuybackIdr: number;
  jewelryBuybackIdr: number;
  totalBuybackIdr: number;
  totalCostIdr: number;
  unrealizedPnlIdr: number;
  unrealizedPnlPct: number;
  totalPhysicalGrams: number;
  totalPureGrams: number;
  realizedPnlIdr: number;
  zakat: ZakatEmasResult;
}

export interface SummarizePortfolioInput {
  assets: AssetRecord[];
  snapshots: GoldPriceSnapshot[];
  settings: ValuationSettings;
  asOfDate: string;
}

export function summarizePortfolio(
  input: SummarizePortfolioInput,
): PortfolioSummary {
  const ref = resolveRef24kBuybackIdr(
    input.snapshots,
    input.settings.manual24kBuybackIdr,
  );

  let activeCount = 0;
  let lmCount = 0;
  let jewelryCount = 0;
  let lmBuybackIdr = 0;
  let jewelryBuybackIdr = 0;
  let totalCostIdr = 0;
  let totalPhysicalGrams = 0;
  let totalPureGrams = 0;
  let realizedPnlIdr = 0;

  const zakatItems = [];

  for (const asset of input.assets) {
    const isActive = asset.status === "owned" || asset.status === "pawned";
    if (!isActive) {
      if (asset.disposal && asset.disposal.disposalType === "sold") {
        realizedPnlIdr +=
          asset.disposal.salePriceIdr -
          (asset.purchasePriceIdr + asset.makingFeeIdr);
      }
      continue;
    }

    activeCount += 1;
    const buybackIdr = estimateAssetBuybackIdr(
      asset,
      input.snapshots,
      ref.valueIdr,
      input.settings,
    );

    if (asset.category === "logam_mulia") {
      lmCount += 1;
      lmBuybackIdr += buybackIdr;
    } else {
      jewelryCount += 1;
      jewelryBuybackIdr += buybackIdr;
    }

    totalCostIdr += asset.purchasePriceIdr + asset.makingFeeIdr;
    totalPhysicalGrams += asset.details.netGoldWeightG;
    totalPureGrams += calculatePureGoldGrams(
      asset.details.netGoldWeightG,
      asset.details.purityPct,
    );

    zakatItems.push({
      netGoldWeightG: asset.details.netGoldWeightG,
      purityPct: asset.details.purityPct,
      acquiredAt: asset.acquiredAt,
      isDailyWear: asset.details.isDailyWear,
    });
  }

  const totalBuybackIdr = lmBuybackIdr + jewelryBuybackIdr;
  const pnl = calculateUnrealizedPnl({
    estimatedBuybackIdr: totalBuybackIdr,
    purchasePriceIdr: totalCostIdr,
    makingFeeIdr: 0,
  });

  const zakat = calculateZakatEmas({
    asOfDate: input.asOfDate,
    ref24kBuybackIdr: ref.valueIdr,
    excludeDailyWear: input.settings.zakatExcludeDailyWear,
    items: zakatItems,
  });

  return {
    ref24kBuybackIdr: ref.valueIdr,
    refPriceSource: ref.source,
    activeCount,
    lmCount,
    jewelryCount,
    lmBuybackIdr,
    jewelryBuybackIdr,
    totalBuybackIdr,
    totalCostIdr,
    unrealizedPnlIdr: pnl.pnlIdr,
    unrealizedPnlPct: pnl.pnlPct,
    totalPhysicalGrams,
    totalPureGrams,
    realizedPnlIdr,
    zakat,
  };
}

export type GoldColor = "kuning" | "putih" | "rose" | "kombinasi";

export type BrandPriceMatchType = "exact" | "per_gram" | "estimated_from_1g";

export interface BrandPriceComparison {
  source: PriceSource;
  sellValueIdr: number | null;
  buybackValueIdr: number;
  spreadIdr: number | null;
  spreadPct: number | null;
  matchType: BrandPriceMatchType;
}

const COMPARISON_SOURCE_ORDER: PriceSource[] = [
  "antam",
  "galeri24",
  "ubs",
  "lotus_archi",
  "minigold",
  "spot_xau_idr",
];

function computeSpread(
  sellValueIdr: number | null,
  buybackValueIdr: number,
): { spreadIdr: number | null; spreadPct: number | null } {
  if (sellValueIdr === null || sellValueIdr <= 0) {
    return { spreadIdr: null, spreadPct: null };
  }
  const spreadIdr = sellValueIdr - buybackValueIdr;
  return { spreadIdr, spreadPct: (spreadIdr / sellValueIdr) * 100 };
}

export function getBrandPriceComparisons(
  weightG: number,
  snapshots: GoldPriceSnapshot[],
): BrandPriceComparison[] {
  if (!Number.isFinite(weightG) || weightG <= 0) return [];

  const sources = Array.from(new Set(snapshots.map((s) => s.source))).sort(
    (a, b) => {
      const ia = COMPARISON_SOURCE_ORDER.indexOf(a);
      const ib = COMPARISON_SOURCE_ORDER.indexOf(b);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    },
  );

  const results: BrandPriceComparison[] = [];

  for (const source of sources) {
    const exact = snapshots.find(
      (s) => s.source === source && s.denominationG === weightG,
    );
    if (exact) {
      const { spreadIdr, spreadPct } = computeSpread(
        exact.sellPriceIdr,
        exact.buybackPriceIdr,
      );
      results.push({
        source,
        sellValueIdr: exact.sellPriceIdr,
        buybackValueIdr: exact.buybackPriceIdr,
        spreadIdr,
        spreadPct,
        matchType: "exact",
      });
      continue;
    }

    const perGram = snapshots.find(
      (s) => s.source === source && s.denominationG === null,
    );
    if (perGram) {
      const buybackValueIdr = perGram.buybackPriceIdr * weightG;
      const sellValueIdr =
        perGram.sellPriceIdr === null ? null : perGram.sellPriceIdr * weightG;
      const { spreadIdr, spreadPct } = computeSpread(
        sellValueIdr,
        buybackValueIdr,
      );
      results.push({
        source,
        sellValueIdr,
        buybackValueIdr,
        spreadIdr,
        spreadPct,
        matchType: "per_gram",
      });
      continue;
    }

    const oneGram = snapshots.find(
      (s) => s.source === source && s.denominationG === 1,
    );
    if (oneGram) {
      const buybackValueIdr = oneGram.buybackPriceIdr * weightG;
      const sellValueIdr =
        oneGram.sellPriceIdr === null ? null : oneGram.sellPriceIdr * weightG;
      const { spreadIdr, spreadPct } = computeSpread(
        sellValueIdr,
        buybackValueIdr,
      );
      results.push({
        source,
        sellValueIdr,
        buybackValueIdr,
        spreadIdr,
        spreadPct,
        matchType: "estimated_from_1g",
      });
    }
  }

  return results;
}

export interface ValuationExplanation {
  mode:
    | "lm_exact"
    | "lm_brand_gram"
    | "lm_ref_fallback"
    | "jewelry"
    | "jewelry_invoice";
  pureGrams: number;
  ref24kBuybackIdr: number;
  grossMetalValueIdr: number;
  cutPctApplied: number;
  cutIdrApplied: number;
  estimatedBuybackIdr: number;
  estimatedSellIdr: number | null;
  spreadIdr: number | null;
}

export function explainAssetValuation(input: {
  category: AssetCategory;
  brand: GoldBrand | null;
  purityPct: number;
  grossWeightG: number;
  netGoldWeightG: number;
  hasReceipt: boolean;
  buybackBasis?: BuybackBasis;
  purchasePriceIdr?: number;
  shopBuybackCutPct: number | null;
  shopBuybackCutIdr?: number | null;
  snapshots: GoldPriceSnapshot[];
  ref24kBuybackIdr: number;
  settings: ValuationSettings;
}): ValuationExplanation {
  const pureGrams = calculatePureGoldGrams(
    input.netGoldWeightG,
    input.purityPct,
  );

  if (input.category === "logam_mulia") {
    if (input.brand) {
      const lm = calculateLmValuation({
        brand: input.brand,
        netGoldWeightG: input.netGoldWeightG,
        snapshots: input.snapshots,
      });
      if (lm) {
        return {
          mode: lm.usedExactDenomination ? "lm_exact" : "lm_brand_gram",
          pureGrams,
          ref24kBuybackIdr: input.ref24kBuybackIdr,
          grossMetalValueIdr: lm.buybackValueIdr,
          cutPctApplied: 0,
          cutIdrApplied: 0,
          estimatedBuybackIdr: lm.buybackValueIdr,
          estimatedSellIdr: lm.sellValueIdr,
          spreadIdr:
            lm.sellValueIdr === null
              ? null
              : lm.sellValueIdr - lm.buybackValueIdr,
        };
      }
    }

    const fallbackValue = pureGrams * input.ref24kBuybackIdr;
    return {
      mode: "lm_ref_fallback",
      pureGrams,
      ref24kBuybackIdr: input.ref24kBuybackIdr,
      grossMetalValueIdr: fallbackValue,
      cutPctApplied: 0,
      cutIdrApplied: 0,
      estimatedBuybackIdr: fallbackValue,
      estimatedSellIdr: null,
      spreadIdr: null,
    };
  }

  const result = calculateJewelryValuation({
    grossWeightG: input.grossWeightG,
    netGoldWeightG: input.netGoldWeightG,
    purityPct: input.purityPct,
    ref24kBuybackIdr: input.ref24kBuybackIdr,
    hasReceipt: input.hasReceipt,
    buybackBasis: input.buybackBasis,
    purchasePriceIdr: input.purchasePriceIdr,
    shopBuybackCutPct: input.shopBuybackCutPct,
    shopBuybackCutIdr: input.shopBuybackCutIdr,
    defaultReceiptCutPct: input.settings.defaultJewelryCutPct,
    defaultReceiptCutIdr: input.settings.defaultJewelryCutIdr,
    defaultNoReceiptCutPct: input.settings.defaultNoReceiptCutPct,
    defaultNoReceiptCutIdr: input.settings.defaultNoReceiptCutIdr,
  });

  const isInvoice =
    input.buybackBasis === "invoice" &&
    typeof input.purchasePriceIdr === "number";

  return {
    mode: isInvoice ? "jewelry_invoice" : "jewelry",
    pureGrams,
    ref24kBuybackIdr: input.ref24kBuybackIdr,
    grossMetalValueIdr: result.baseValueIdr,
    cutPctApplied: result.cutPctApplied,
    cutIdrApplied: result.cutIdrApplied,
    estimatedBuybackIdr: result.estimatedBuybackIdr,
    estimatedSellIdr: null,
    spreadIdr: null,
  };
}

