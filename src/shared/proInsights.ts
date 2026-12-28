import {
  calculatePureGoldGrams,
  type GoldBrand,
  type GoldPriceSnapshot,
} from "./gold";
import {
  estimateAssetBuybackIdr,
  type AssetCategory,
  type AssetRecord,
  type PortfolioSummary,
  type ValuationSettings,
} from "./portfolio";

export type VaultHealthAction =
  | "upgrade_cloud"
  | "upload_receipts"
  | "open_dossier"
  | "setup_pin"
  | "assign_locations";

export interface VaultHealthCheck {
  key: VaultHealthAction;
  passed: boolean;
  points: number;
  maxPoints: number;
}

export interface VaultHealthResult {
  score: number;
  level: "low" | "medium" | "strong";
  checks: VaultHealthCheck[];
}

export function computeVaultHealthScore(input: {
  isGuest: boolean;
  isPro: boolean;
  activeCount: number;
  missingReceiptCount: number;
  assignedLocationCount: number;
  hasPin: boolean;
  privacyModeDefault: boolean;
}): VaultHealthResult {
  const {
    isGuest,
    isPro,
    activeCount,
    missingReceiptCount,
    assignedLocationCount,
    hasPin,
    privacyModeDefault,
  } = input;

  const cloudPoints = isPro ? 30 : !isGuest ? 10 : 0;
  const receiptPoints =
    activeCount === 0
      ? 30
      : Math.round((30 * Math.max(0, activeCount - missingReceiptCount)) / activeCount);
  const locationTarget = Math.ceil(activeCount / 2);
  const locationPassed = activeCount === 0 || assignedLocationCount >= locationTarget;
  const locationPoints = locationPassed
    ? 10
    : Math.round((10 * assignedLocationCount) / Math.max(1, activeCount));
  const dossierPoints = isPro ? 10 : 0;
  const pinPoints = (hasPin ? 15 : 0) + (privacyModeDefault ? 5 : 0);

  const checks: VaultHealthCheck[] = [
    {
      key: "upgrade_cloud",
      passed: isPro,
      points: cloudPoints,
      maxPoints: 30,
    },
    {
      key: "upload_receipts",
      passed: missingReceiptCount === 0,
      points: receiptPoints,
      maxPoints: 30,
    },
    {
      key: "assign_locations",
      passed: locationPassed,
      points: locationPoints,
      maxPoints: 10,
    },
    {
      key: "open_dossier",
      passed: isPro,
      points: dossierPoints,
      maxPoints: 10,
    },
    {
      key: "setup_pin",
      passed: hasPin,
      points: pinPoints,
      maxPoints: 20,
    },
  ];

  const rawScore = checks.reduce((sum, item) => sum + item.points, 0);
  const score = Math.max(0, Math.min(100, rawScore));
  const level = score >= 80 ? "strong" : score >= 50 ? "medium" : "low";

  return { score, level, checks };
}

export interface BrandBreakdownRow {
  key: string;
  category: AssetCategory;
  brand: GoldBrand | null;
  count: number;
  pureGrams: number;
  costIdr: number;
  buybackIdr: number;
  pnlIdr: number;
  pnlPct: number;
  sharePct: number;
}

export interface PriceProjection {
  pctChange: number;
  projectedRef24kIdr: number;
  projectedBuybackIdr: number;
  projectedPnlIdr: number;
  projectedPnlPct: number;
}

export interface VaultAnalyticsResult {
  avgCostPerPureGramIdr: number;
  effectiveBuybackPerPureGramIdr: number;
  meltValue24kIdr: number;
  spreadDragIdr: number;
  spreadDragPct: number;
  breakEven24kIdr: number | null;
  breakEvenDeltaPct: number | null;
  brandBreakdown: BrandBreakdownRow[];
}

export function simulatePortfolioAtRefPrice(
  assets: AssetRecord[],
  snapshots: GoldPriceSnapshot[],
  baseRef24kIdr: number,
  candidateRef24kIdr: number,
  settings: ValuationSettings,
): number {
  const scale = baseRef24kIdr > 0 ? candidateRef24kIdr / baseRef24kIdr : 0;
  const scaledSnapshots: GoldPriceSnapshot[] = snapshots.map((snap) => ({
    ...snap,
    buybackPriceIdr: snap.buybackPriceIdr * scale,
    sellPriceIdr: snap.sellPriceIdr === null ? null : snap.sellPriceIdr * scale,
  }));

  let total = 0;
  for (const asset of assets) {
    if (asset.status !== "owned" && asset.status !== "pawned") continue;
    total += estimateAssetBuybackIdr(
      asset,
      scaledSnapshots,
      candidateRef24kIdr,
      settings,
    );
  }
  return total;
}

export function computeVaultAnalytics(input: {
  assets: AssetRecord[];
  snapshots: GoldPriceSnapshot[];
  summary: PortfolioSummary;
  settings: ValuationSettings;
}): VaultAnalyticsResult {
  const { assets, snapshots, summary, settings } = input;

  const avgCostPerPureGramIdr =
    summary.totalPureGrams > 0 ? summary.totalCostIdr / summary.totalPureGrams : 0;
  const effectiveBuybackPerPureGramIdr =
    summary.totalPureGrams > 0 ? summary.totalBuybackIdr / summary.totalPureGrams : 0;

  const meltValue24kIdr = summary.totalPureGrams * summary.ref24kBuybackIdr;
  const spreadDragIdr = Math.max(0, meltValue24kIdr - summary.totalBuybackIdr);
  const spreadDragPct =
    meltValue24kIdr > 0 ? (spreadDragIdr / meltValue24kIdr) * 100 : 0;

  let breakEven24kIdr: number | null = null;
  let breakEvenDeltaPct: number | null = null;

  if (
    summary.totalCostIdr > 0 &&
    summary.totalPureGrams > 0 &&
    summary.ref24kBuybackIdr > 0
  ) {
    const low0 = 0;
    const high0 = Math.max(summary.ref24kBuybackIdr * 10, 50_000_000);
    const maxBuyback = simulatePortfolioAtRefPrice(
      assets,
      snapshots,
      summary.ref24kBuybackIdr,
      high0,
      settings,
    );

    if (maxBuyback >= summary.totalCostIdr) {
      let lo = low0;
      let hi = high0;
      for (let i = 0; i < 45; i++) {
        const mid = (lo + hi) / 2;
        const val = simulatePortfolioAtRefPrice(
          assets,
          snapshots,
          summary.ref24kBuybackIdr,
          mid,
          settings,
        );
        if (val >= summary.totalCostIdr) {
          hi = mid;
        } else {
          lo = mid;
        }
      }
      breakEven24kIdr = hi;
      breakEvenDeltaPct =
        ((breakEven24kIdr - summary.ref24kBuybackIdr) / summary.ref24kBuybackIdr) * 100;
    }
  }

  const buckets = new Map<
    string,
    {
      key: string;
      category: AssetCategory;
      brand: GoldBrand | null;
      count: number;
      pureGrams: number;
      costIdr: number;
      buybackIdr: number;
    }
  >();

  for (const asset of assets) {
    if (asset.status !== "owned" && asset.status !== "pawned") continue;
    const key =
      asset.category === "perhiasan"
        ? "perhiasan"
        : (asset.details.brand ?? "other");
    const pureG = calculatePureGoldGrams(
      asset.details.netGoldWeightG,
      asset.details.purityPct,
    );
    const cost = asset.purchasePriceIdr + asset.makingFeeIdr;
    const buyback = estimateAssetBuybackIdr(
      asset,
      snapshots,
      summary.ref24kBuybackIdr,
      settings,
    );

    const existing = buckets.get(key) ?? {
      key,
      category: asset.category,
      brand: asset.category === "perhiasan" ? null : (asset.details.brand ?? "other"),
      count: 0,
      pureGrams: 0,
      costIdr: 0,
      buybackIdr: 0,
    };
    existing.count += 1;
    existing.pureGrams += pureG;
    existing.costIdr += cost;
    existing.buybackIdr += buyback;
    buckets.set(key, existing);
  }

  const brandBreakdown: BrandBreakdownRow[] = Array.from(buckets.values())
    .map((bucket) => {
      const pnlIdr = bucket.buybackIdr - bucket.costIdr;
      const pnlPct = bucket.costIdr > 0 ? (pnlIdr / bucket.costIdr) * 100 : 0;
      const sharePct =
        summary.totalBuybackIdr > 0
          ? (bucket.buybackIdr / summary.totalBuybackIdr) * 100
          : 0;
      return {
        ...bucket,
        pnlIdr,
        pnlPct,
        sharePct,
      };
    })
    .sort((a, b) => b.buybackIdr - a.buybackIdr);

  return {
    avgCostPerPureGramIdr,
    effectiveBuybackPerPureGramIdr,
    meltValue24kIdr,
    spreadDragIdr,
    spreadDragPct,
    breakEven24kIdr,
    breakEvenDeltaPct,
    brandBreakdown,
  };
}

export function projectPortfolioScenario(input: {
  assets: AssetRecord[];
  snapshots: GoldPriceSnapshot[];
  summary: PortfolioSummary;
  settings: ValuationSettings;
  pctChange: number;
}): PriceProjection {
  const { assets, snapshots, summary, settings, pctChange } = input;
  const projectedRef24kIdr = Math.max(
    0,
    summary.ref24kBuybackIdr * (1 + pctChange / 100),
  );
  const projectedBuybackIdr = simulatePortfolioAtRefPrice(
    assets,
    snapshots,
    summary.ref24kBuybackIdr,
    projectedRef24kIdr,
    settings,
  );
  const projectedPnlIdr = projectedBuybackIdr - summary.totalCostIdr;
  const projectedPnlPct =
    summary.totalCostIdr > 0 ? (projectedPnlIdr / summary.totalCostIdr) * 100 : 0;

  return {
    pctChange,
    projectedRef24kIdr,
    projectedBuybackIdr,
    projectedPnlIdr,
    projectedPnlPct,
  };
}

export type LiquidationStrategy = "min_loss" | "max_profit" | "keep_bars";

export interface LiquidationItem<T extends AssetRecord = AssetRecord> {
  asset: T;
  buybackIdr: number;
  meltValueIdr: number;
  costIdr: number;
  haircutLossIdr: number;
  haircutPct: number;
  realizedPnlIdr: number;
  realizedPnlPct: number;
}

export interface LiquidationPlan<T extends AssetRecord = AssetRecord> {
  strategy: LiquidationStrategy;
  targetIdr: number;
  sellableCount: number;
  totalSellableIdr: number;
  selected: LiquidationItem<T>[];
  totalBuybackIdr: number;
  oversellIdr: number;
  shortfallIdr: number;
  totalHaircutLossIdr: number;
  totalRealizedPnlIdr: number;
  savedHaircutIdr: number;
}

function scoreSubset(
  items: LiquidationItem<AssetRecord>[],
  strategy: LiquidationStrategy,
  targetIdr: number,
): number {
  let sumBuyback = 0;
  let sumHaircut = 0;
  let sumPnl = 0;
  let sumLmBuyback = 0;
  for (const item of items) {
    sumBuyback += item.buybackIdr;
    sumHaircut += item.haircutLossIdr;
    sumPnl += item.realizedPnlIdr;
    if (item.asset.category === "logam_mulia") {
      sumLmBuyback += item.buybackIdr;
    }
  }
  const oversell = Math.max(0, sumBuyback - targetIdr);
  if (strategy === "max_profit") {
    return -sumPnl + oversell * 0.05;
  }
  if (strategy === "keep_bars") {
    return sumLmBuyback * 0.25 + sumHaircut + oversell * 0.12;
  }
  return sumHaircut + oversell * 0.12;
}

export function optimizeLiquidation<T extends AssetRecord>(input: {
  assets: T[];
  targetIdr: number;
  strategy: LiquidationStrategy;
  snapshots: GoldPriceSnapshot[];
  ref24kBuybackIdr: number;
  settings: ValuationSettings;
}): LiquidationPlan<T> {
  const { assets, targetIdr, strategy, snapshots, ref24kBuybackIdr, settings } =
    input;

  const sellable: LiquidationItem<T>[] = [];
  for (const asset of assets) {
    if (asset.status !== "owned") continue;
    const buybackIdr = estimateAssetBuybackIdr(
      asset,
      snapshots,
      ref24kBuybackIdr,
      settings,
    );
    if (buybackIdr <= 0) continue;

    const pureG = calculatePureGoldGrams(
      asset.details.netGoldWeightG,
      asset.details.purityPct,
    );
    const meltValueIdr = pureG * ref24kBuybackIdr;
    const costIdr = asset.purchasePriceIdr + asset.makingFeeIdr;
    const haircutLossIdr = Math.max(0, meltValueIdr - buybackIdr);
    const haircutPct = meltValueIdr > 0 ? (haircutLossIdr / meltValueIdr) * 100 : 0;
    const realizedPnlIdr = buybackIdr - costIdr;
    const realizedPnlPct = costIdr > 0 ? (realizedPnlIdr / costIdr) * 100 : 0;

    sellable.push({
      asset,
      buybackIdr,
      meltValueIdr,
      costIdr,
      haircutLossIdr,
      haircutPct,
      realizedPnlIdr,
      realizedPnlPct,
    });
  }

  const totalSellableIdr = sellable.reduce((s, item) => s + item.buybackIdr, 0);

  if (targetIdr <= 0 || sellable.length === 0) {
    return {
      strategy,
      targetIdr,
      sellableCount: sellable.length,
      totalSellableIdr,
      selected: [],
      totalBuybackIdr: 0,
      oversellIdr: 0,
      shortfallIdr: Math.max(0, targetIdr),
      totalHaircutLossIdr: 0,
      totalRealizedPnlIdr: 0,
      savedHaircutIdr: 0,
    };
  }

  if (totalSellableIdr <= targetIdr) {
    const totalHaircutLossIdr = sellable.reduce(
      (s, item) => s + item.haircutLossIdr,
      0,
    );
    const totalRealizedPnlIdr = sellable.reduce(
      (s, item) => s + item.realizedPnlIdr,
      0,
    );
    return {
      strategy,
      targetIdr,
      sellableCount: sellable.length,
      totalSellableIdr,
      selected: sellable,
      totalBuybackIdr: totalSellableIdr,
      oversellIdr: 0,
      shortfallIdr: Math.max(0, targetIdr - totalSellableIdr),
      totalHaircutLossIdr,
      totalRealizedPnlIdr,
      savedHaircutIdr: 0,
    };
  }

  let selected: LiquidationItem<T>[] = [];

  if (sellable.length <= 16) {
    const totalMasks = 1 << sellable.length;
    let bestMask = 0;
    let bestScore = Number.POSITIVE_INFINITY;

    for (let mask = 1; mask < totalMasks; mask++) {
      let sumBuyback = 0;
      for (let i = 0; i < sellable.length; i++) {
        if (mask & (1 << i)) sumBuyback += sellable[i]!.buybackIdr;
      }
      if (sumBuyback < targetIdr) continue;

      const subset: LiquidationItem<T>[] = [];
      for (let i = 0; i < sellable.length; i++) {
        if (mask & (1 << i)) subset.push(sellable[i]!);
      }
      const s = scoreSubset(subset, strategy, targetIdr);
      if (s < bestScore) {
        bestScore = s;
        bestMask = mask;
      }
    }

    for (let i = 0; i < sellable.length; i++) {
      if (bestMask & (1 << i)) selected.push(sellable[i]!);
    }
  } else {
    const ordered = sellable.slice().sort((a, b) => {
      if (strategy === "max_profit") {
        return b.realizedPnlPct - a.realizedPnlPct;
      }
      if (strategy === "keep_bars") {
        const aIsBar = a.asset.category === "logam_mulia" ? 1 : 0;
        const bIsBar = b.asset.category === "logam_mulia" ? 1 : 0;
        if (aIsBar !== bIsBar) return aIsBar - bIsBar;
      }
      return a.haircutPct - b.haircutPct;
    });

    let sumBuyback = 0;
    for (const item of ordered) {
      if (sumBuyback >= targetIdr) break;
      selected.push(item);
      sumBuyback += item.buybackIdr;
    }

    // Trim redundant items keeping sum >= targetIdr
    for (let i = selected.length - 1; i >= 0; i--) {
      const candidate = selected[i]!;
      if (sumBuyback - candidate.buybackIdr >= targetIdr) {
        selected.splice(i, 1);
        sumBuyback -= candidate.buybackIdr;
      }
    }
  }

  // Order selected nicely for display
  selected = selected.slice().sort((a, b) => b.buybackIdr - a.buybackIdr);

  const totalBuybackIdr = selected.reduce((s, item) => s + item.buybackIdr, 0);
  const totalHaircutLossIdr = selected.reduce(
    (s, item) => s + item.haircutLossIdr,
    0,
  );
  const totalRealizedPnlIdr = selected.reduce(
    (s, item) => s + item.realizedPnlIdr,
    0,
  );

  // Compute worst-case naive haircut picking (highest haircut items first)
  const worstOrdered = sellable.slice().sort((a, b) => {
    if (b.haircutPct !== a.haircutPct) return b.haircutPct - a.haircutPct;
    return b.haircutLossIdr - a.haircutLossIdr;
  });
  let worstSum = 0;
  let worstHaircut = 0;
  for (const item of worstOrdered) {
    if (worstSum >= targetIdr) break;
    worstSum += item.buybackIdr;
    worstHaircut += item.haircutLossIdr;
  }

  const savedHaircutIdr = Math.max(
    0,
    Math.round(worstHaircut - totalHaircutLossIdr),
  );

  return {
    strategy,
    targetIdr,
    sellableCount: sellable.length,
    totalSellableIdr,
    selected,
    totalBuybackIdr,
    oversellIdr: Math.max(0, totalBuybackIdr - targetIdr),
    shortfallIdr: Math.max(0, targetIdr - totalBuybackIdr),
    totalHaircutLossIdr,
    totalRealizedPnlIdr,
    savedHaircutIdr,
  };
}
