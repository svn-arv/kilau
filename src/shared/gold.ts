export const ZAKAT_NISAB_GRAMS = 85;
export const ZAKAT_RATE = 0.025;
export const DEFAULT_JEWELRY_CUT_PCT = 10;
export const DEFAULT_NO_RECEIPT_CUT_PCT = 20;

export type GoldBrand =
  | "antam"
  | "ubs"
  | "galeri24"
  | "lotus_archi"
  | "minigold"
  | "other";

export type PriceSource = GoldBrand | "spot_xau_idr" | "manual";

export interface GoldPriceSnapshot {
  source: PriceSource;
  denominationG: number | null;
  sellPriceIdr: number | null;
  buybackPriceIdr: number;
}

const KARAT_PURITY_PCT: Record<string, number> = {
  "24K": 99.9,
  "23K": 95.8,
  "22K": 91.6,
  "20K": 83.3,
  "18K": 75,
  "17K": 70,
  "16K": 66.7,
  "14K": 58.5,
  "10K": 41.7,
  "9K": 37.5,
  "8K": 33.3,
};

export function getPurityPctForKarat(karatLabel: string): number | undefined {
  return KARAT_PURITY_PCT[karatLabel.toUpperCase()];
}

export function getKaratLabelForPurity(purityPct: number): string | undefined {
  return Object.entries(KARAT_PURITY_PCT).find(
    ([, pct]) => Math.abs(pct - purityPct) < 0.001,
  )?.[0];
}

export function calculatePureGoldGrams(
  netGoldWeightG: number,
  purityPct: number,
): number {
  return netGoldWeightG * (purityPct / 100);
}

export interface LmValuationInput {
  brand: GoldBrand;
  netGoldWeightG: number;
  snapshots: GoldPriceSnapshot[];
}

export interface LmValuationResult {
  buybackValueIdr: number;
  sellValueIdr: number | null;
  usedExactDenomination: boolean;
}

export function calculateLmValuation(
  input: LmValuationInput,
): LmValuationResult | null {
  const exact = input.snapshots.find(
    (s) => s.source === input.brand && s.denominationG === input.netGoldWeightG,
  );
  if (exact) {
    return {
      buybackValueIdr: exact.buybackPriceIdr,
      sellValueIdr: exact.sellPriceIdr,
      usedExactDenomination: true,
    };
  }

  const perGram = input.snapshots.find(
    (s) => s.source === input.brand && s.denominationG === null,
  );
  if (!perGram) {
    return null;
  }

  return {
    buybackValueIdr: perGram.buybackPriceIdr * input.netGoldWeightG,
    sellValueIdr:
      perGram.sellPriceIdr === null
        ? null
        : perGram.sellPriceIdr * input.netGoldWeightG,
    usedExactDenomination: false,
  };
}

export type BuybackBasis = "market" | "invoice";

export interface JewelryValuationInput {
  grossWeightG: number;
  netGoldWeightG: number;
  purityPct: number;
  ref24kBuybackIdr: number;
  hasReceipt: boolean;
  buybackBasis?: BuybackBasis;
  purchasePriceIdr?: number;
  shopBuybackCutPct?: number | null;
  shopBuybackCutIdr?: number | null;
  defaultReceiptCutPct?: number;
  defaultReceiptCutIdr?: number | null;
  defaultNoReceiptCutPct?: number;
  defaultNoReceiptCutIdr?: number | null;
}

export interface JewelryValuationResult {
  baseValueIdr: number;
  cutPctApplied: number;
  cutIdrApplied: number;
  estimatedBuybackIdr: number;
}

export function calculateJewelryValuation(
  input: JewelryValuationInput,
): JewelryValuationResult {
  const defaultReceiptCut = input.defaultReceiptCutPct ?? DEFAULT_JEWELRY_CUT_PCT;
  const defaultNoReceiptCut =
    input.defaultNoReceiptCutPct ?? DEFAULT_NO_RECEIPT_CUT_PCT;

  const pureGrams = calculatePureGoldGrams(
    input.netGoldWeightG,
    input.purityPct,
  );
  const useInvoice =
    input.buybackBasis === "invoice" &&
    typeof input.purchasePriceIdr === "number";
  const baseValueIdr = useInvoice
    ? input.purchasePriceIdr!
    : pureGrams * input.ref24kBuybackIdr;

  let flatCutIdr: number | null = null;
  if (input.hasReceipt) {
    if (typeof input.shopBuybackCutIdr === "number" && input.shopBuybackCutIdr >= 0) {
      flatCutIdr = input.shopBuybackCutIdr;
    } else if (
      (input.shopBuybackCutPct === null || input.shopBuybackCutPct === undefined) &&
      typeof input.defaultReceiptCutIdr === "number" &&
      input.defaultReceiptCutIdr >= 0
    ) {
      flatCutIdr = input.defaultReceiptCutIdr;
    }
  } else if (
    typeof input.defaultNoReceiptCutIdr === "number" &&
    input.defaultNoReceiptCutIdr >= 0
  ) {
    flatCutIdr = input.defaultNoReceiptCutIdr;
  }

  if (flatCutIdr !== null) {
    return {
      baseValueIdr,
      cutPctApplied: 0,
      cutIdrApplied: flatCutIdr,
      estimatedBuybackIdr: Math.max(0, baseValueIdr - flatCutIdr),
    };
  }

  const cutPctApplied = input.hasReceipt
    ? (input.shopBuybackCutPct ?? defaultReceiptCut)
    : defaultNoReceiptCut;
  const cutIdrApplied = baseValueIdr * (cutPctApplied / 100);

  return {
    baseValueIdr,
    cutPctApplied,
    cutIdrApplied,
    estimatedBuybackIdr: Math.max(0, baseValueIdr - cutIdrApplied),
  };
}

export interface UnrealizedPnlInput {
  estimatedBuybackIdr: number;
  purchasePriceIdr: number;
  makingFeeIdr: number;
}

export interface UnrealizedPnlResult {
  totalCostIdr: number;
  pnlIdr: number;
  pnlPct: number;
}

export function calculateUnrealizedPnl(
  input: UnrealizedPnlInput,
): UnrealizedPnlResult {
  const totalCostIdr = input.purchasePriceIdr + input.makingFeeIdr;
  const pnlIdr = input.estimatedBuybackIdr - totalCostIdr;
  const pnlPct = totalCostIdr === 0 ? 0 : (pnlIdr / totalCostIdr) * 100;

  return { totalCostIdr, pnlIdr, pnlPct };
}

export interface ZakatGoldItem {
  netGoldWeightG: number;
  purityPct: number;
  acquiredAt: string;
  isDailyWear: boolean;
}

export interface ZakatEmasInput {
  asOfDate: string;
  ref24kBuybackIdr: number;
  excludeDailyWear: boolean;
  items: ZakatGoldItem[];
}

export interface ZakatEmasResult {
  eligiblePureGrams: number;
  nisabProgressPct: number;
  meetsNisab: boolean;
  zakatDueGrams: number;
  zakatDueIdr: number;
}

function getOneYearEarlierIso(dateStr: string): string {
  const [year, month, day] = dateStr.split("-").map(Number);
  const prior = new Date(Date.UTC(year - 1, month - 1, day));
  return prior.toISOString().slice(0, 10);
}

export function calculateZakatEmas(input: ZakatEmasInput): ZakatEmasResult {
  const haulCutoff = getOneYearEarlierIso(input.asOfDate);

  let eligiblePureGrams = 0;
  for (const item of input.items) {
    if (input.excludeDailyWear && item.isDailyWear) {
      continue;
    }
    if (item.acquiredAt > haulCutoff) {
      continue;
    }
    eligiblePureGrams += calculatePureGoldGrams(
      item.netGoldWeightG,
      item.purityPct,
    );
  }

  const nisabProgressPct = (eligiblePureGrams / ZAKAT_NISAB_GRAMS) * 100;
  const meetsNisab = eligiblePureGrams >= ZAKAT_NISAB_GRAMS;
  const zakatDueGrams = meetsNisab ? eligiblePureGrams * ZAKAT_RATE : 0;
  const zakatDueIdr = zakatDueGrams * input.ref24kBuybackIdr;

  return {
    eligiblePureGrams,
    nisabProgressPct,
    meetsNisab,
    zakatDueGrams,
    zakatDueIdr,
  };
}

const idrFormatter = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const gramsFormatter = new Intl.NumberFormat("id-ID", {
  minimumFractionDigits: 0,
  maximumFractionDigits: 3,
});

export function formatIdr(amountIdr: number): string {
  return idrFormatter.format(amountIdr);
}

export function formatGrams(grams: number): string {
  return `${gramsFormatter.format(grams)} g`;
}

export function getWibDateIso(now: Date = new Date()): string {
  const wib = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  return wib.toISOString().slice(0, 10);
}
