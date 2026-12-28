import { getWibDateIso, type GoldBrand } from "../../shared/gold";
import type { Locale } from "../../shared/i18n";
import type {
  AssetCategory,
  GoldColor,
  JewelryType,
} from "../../shared/portfolio";
import type { AssetFormInput, FullAsset } from "./api";

export type GiftOccasion = "thr" | "nikah" | "aqiqah" | "ultah" | "hadiah";
export type GiftDeliveryType = "fisik" | "transfer";

export const GIFT_OCCASION_LABELS: Record<GiftOccasion, string> = {
  thr: "THR Emas",
  nikah: "Kado Pernikahan",
  aqiqah: "Hadiah Aqiqah",
  ultah: "Ulang Tahun",
  hadiah: "Kado Spesial",
};

const GIFT_OCCASION_LABELS_EN: Record<GiftOccasion, string> = {
  thr: "Gold THR / Holiday Gift",
  nikah: "Wedding Gift",
  aqiqah: "Baby / Aqiqah Gift",
  ultah: "Birthday Gift",
  hadiah: "Special Gift",
};

export const GIFT_DELIVERY_LABELS: Record<GiftDeliveryType, string> = {
  fisik: "Emas Fisik (CertiCard / MiniGold)",
  transfer: "Setara Nilai Emas (Transfer / QRIS Langsung)",
};

const GIFT_DELIVERY_LABELS_EN: Record<GiftDeliveryType, string> = {
  fisik: "Physical Gold (CertiCard / MiniGold)",
  transfer: "Gold-Value Equivalent (Direct Transfer / QRIS)",
};

export function getGiftOccasionLabels(
  locale: Locale = "id",
): Record<GiftOccasion, string> {
  return locale === "en" ? GIFT_OCCASION_LABELS_EN : GIFT_OCCASION_LABELS;
}

export function getGiftDeliveryLabels(
  locale: Locale = "id",
): Record<GiftDeliveryType, string> {
  return locale === "en" ? GIFT_DELIVERY_LABELS_EN : GIFT_DELIVERY_LABELS;
}

export interface GiftCardPayload {
  v: 1;
  kind: "kado";
  occasion: GiftOccasion;
  delivery: GiftDeliveryType;
  brand: GoldBrand;
  grams: number;
  snapshotIdr: number;
  createdDate: string;
  senderName: string;
  recipientName: string;
  message: string;
}

export interface HandoffAssetPayload {
  v: 1;
  kind: "hibah";
  senderName: string;
  recipientName: string;
  note: string;
  createdDate: string;
  asset: {
    category: AssetCategory;
    name: string;
    brand: GoldBrand | null;
    series: string | null;
    serialNumber: string | null;
    productionYear: number | null;
    packagingIntact: boolean;
    jewelryType: JewelryType | null;
    karatLabel: string | null;
    goldColor: GoldColor | null;
    purityPct: number;
    grossWeightG: number;
    netGoldWeightG: number;
    hasReceipt: boolean;
    invoiceNumber: string | null;
    sellerName: string | null;
    acquiredAt: string;
    purchasePriceIdr: number;
  };
}

const VALID_OCCASIONS = new Set<string>([
  "thr",
  "nikah",
  "aqiqah",
  "ultah",
  "hadiah",
]);
const VALID_DELIVERIES = new Set<string>(["fisik", "transfer"]);
const VALID_BRANDS = new Set<string>([
  "antam",
  "ubs",
  "galeri24",
  "lotus_archi",
  "minigold",
  "other",
]);
const VALID_CATEGORIES = new Set<string>(["logam_mulia", "perhiasan"]);
const VALID_JEWELRY_TYPES = new Set<string>([
  "cincin",
  "kalung",
  "gelang",
  "anting",
  "liontin",
  "lainnya",
]);
const VALID_GOLD_COLORS = new Set<string>(["kuning", "putih", "rose", "kombinasi"]);
const MAX_ENCODED_LENGTH = 8192;

function clampText(value: unknown, maxLen: number): string {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, maxLen);
}

function encodeUtf8Base64Url(json: string): string {
  const bytes = new TextEncoder().encode(json);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function decodeUtf8Base64Url(encoded: string): string | null {
  if (!encoded || encoded.length > MAX_ENCODED_LENGTH) return null;
  try {
    const normalized = encoded.replace(/-/g, "+").replace(/_/g, "/");
    const pad = normalized.length % 4 === 0 ? "" : "=".repeat(4 - (normalized.length % 4));
    const binary = atob(normalized + pad);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
  } catch {
    return null;
  }
}

export function encodeGiftCardLink(
  origin: string,
  payload: GiftCardPayload,
): string {
  const sanitized: GiftCardPayload = {
    v: 1,
    kind: "kado",
    occasion: VALID_OCCASIONS.has(payload.occasion) ? payload.occasion : "hadiah",
    delivery: VALID_DELIVERIES.has(payload.delivery) ? payload.delivery : "fisik",
    brand: VALID_BRANDS.has(payload.brand) ? payload.brand : "antam",
    grams: Number.isFinite(payload.grams) && payload.grams > 0 ? payload.grams : 0.5,
    snapshotIdr:
      Number.isFinite(payload.snapshotIdr) && payload.snapshotIdr >= 0
        ? Math.round(payload.snapshotIdr)
        : 0,
    createdDate: clampText(payload.createdDate, 10) || getWibDateIso(),
    senderName: clampText(payload.senderName, 60),
    recipientName: clampText(payload.recipientName, 60),
    message: clampText(payload.message, 280),
  };
  const encoded = encodeUtf8Base64Url(JSON.stringify(sanitized));
  return `${origin.replace(/\/+$/, "")}/kado#${encoded}`;
}

export function decodeGiftCardHash(hash: string): GiftCardPayload | null {
  const raw = hash.startsWith("#") ? hash.slice(1) : hash;
  const json = decodeUtf8Base64Url(raw);
  if (!json) return null;
  try {
    const parsed = JSON.parse(json) as Partial<GiftCardPayload>;
    if (parsed.v !== 1 || parsed.kind !== "kado") return null;
    const grams = Number(parsed.grams);
    if (!Number.isFinite(grams) || grams <= 0 || grams > 10000) return null;
    const snapshotIdr = Number(parsed.snapshotIdr ?? 0);
    if (!Number.isFinite(snapshotIdr) || snapshotIdr < 0) return null;

    return {
      v: 1,
      kind: "kado",
      occasion: VALID_OCCASIONS.has(String(parsed.occasion))
        ? (parsed.occasion as GiftOccasion)
        : "hadiah",
      delivery: VALID_DELIVERIES.has(String(parsed.delivery))
        ? (parsed.delivery as GiftDeliveryType)
        : "fisik",
      brand: VALID_BRANDS.has(String(parsed.brand))
        ? (parsed.brand as GoldBrand)
        : "antam",
      grams,
      snapshotIdr: Math.round(snapshotIdr),
      createdDate:
        typeof parsed.createdDate === "string" &&
        /^\d{4}-\d{2}-\d{2}$/.test(parsed.createdDate)
          ? parsed.createdDate
          : getWibDateIso(),
      senderName: clampText(parsed.senderName, 60),
      recipientName: clampText(parsed.recipientName, 60),
      message: clampText(parsed.message, 280),
    };
  } catch {
    return null;
  }
}

export function buildHandoffPayloadFromAsset(input: {
  asset: FullAsset;
  senderName: string;
  recipientName: string;
  note: string;
  includeSerial: boolean;
  includePurchasePrice: boolean;
}): HandoffAssetPayload {
  const { asset } = input;
  return {
    v: 1,
    kind: "hibah",
    senderName: clampText(input.senderName, 60),
    recipientName: clampText(input.recipientName, 60),
    note: clampText(input.note, 280),
    createdDate: getWibDateIso(),
    asset: {
      category: asset.category,
      name: clampText(asset.name, 100),
      brand: asset.details.brand,
      series: asset.details.series ? clampText(asset.details.series, 60) : null,
      serialNumber:
        input.includeSerial && asset.details.serialNumber
          ? clampText(asset.details.serialNumber, 60)
          : null,
      productionYear: asset.details.productionYear,
      packagingIntact: asset.details.packagingIntact,
      jewelryType: asset.details.jewelryType,
      karatLabel: asset.details.karatLabel
        ? clampText(asset.details.karatLabel, 20)
        : null,
      goldColor: asset.details.goldColor,
      purityPct: asset.details.purityPct,
      grossWeightG: asset.details.grossWeightG,
      netGoldWeightG: asset.details.netGoldWeightG,
      hasReceipt: asset.details.hasReceipt,
      invoiceNumber: asset.details.invoiceNumber
        ? clampText(asset.details.invoiceNumber, 60)
        : null,
      sellerName: asset.sellerName ? clampText(asset.sellerName, 80) : null,
      acquiredAt: asset.acquiredAt,
      purchasePriceIdr: input.includePurchasePrice
        ? Math.round(asset.purchasePriceIdr)
        : 0,
    },
  };
}

export function encodeHandoffLink(
  origin: string,
  payload: HandoffAssetPayload,
): string {
  const encoded = encodeUtf8Base64Url(JSON.stringify(payload));
  return `${origin.replace(/\/+$/, "")}/hibah#${encoded}`;
}

export function decodeHandoffHash(hash: string): HandoffAssetPayload | null {
  const raw = hash.startsWith("#") ? hash.slice(1) : hash;
  const json = decodeUtf8Base64Url(raw);
  if (!json) return null;
  try {
    const parsed = JSON.parse(json) as Partial<HandoffAssetPayload>;
    if (parsed.v !== 1 || parsed.kind !== "hibah" || !parsed.asset) return null;
    const a = parsed.asset;
    if (!VALID_CATEGORIES.has(String(a.category))) return null;
    const name = clampText(a.name, 100);
    const purityPct = Number(a.purityPct);
    const grossWeightG = Number(a.grossWeightG);
    const netGoldWeightG = Number(a.netGoldWeightG);
    if (
      !name ||
      !Number.isFinite(purityPct) ||
      purityPct <= 0 ||
      purityPct > 100 ||
      !Number.isFinite(grossWeightG) ||
      grossWeightG <= 0 ||
      !Number.isFinite(netGoldWeightG) ||
      netGoldWeightG <= 0 ||
      netGoldWeightG > grossWeightG
    ) {
      return null;
    }

    const purchasePriceIdr = Number(a.purchasePriceIdr ?? 0);
    return {
      v: 1,
      kind: "hibah",
      senderName: clampText(parsed.senderName, 60),
      recipientName: clampText(parsed.recipientName, 60),
      note: clampText(parsed.note, 280),
      createdDate:
        typeof parsed.createdDate === "string" &&
        /^\d{4}-\d{2}-\d{2}$/.test(parsed.createdDate)
          ? parsed.createdDate
          : getWibDateIso(),
      asset: {
        category: a.category as AssetCategory,
        name,
        brand: VALID_BRANDS.has(String(a.brand)) ? (a.brand as GoldBrand) : null,
        series: a.series ? clampText(a.series, 60) : null,
        serialNumber: a.serialNumber ? clampText(a.serialNumber, 60) : null,
        productionYear:
          typeof a.productionYear === "number" &&
          Number.isInteger(a.productionYear) &&
          a.productionYear >= 1900 &&
          a.productionYear <= 2100
            ? a.productionYear
            : null,
        packagingIntact: Boolean(a.packagingIntact ?? true),
        jewelryType: VALID_JEWELRY_TYPES.has(String(a.jewelryType))
          ? (a.jewelryType as JewelryType)
          : null,
        karatLabel: a.karatLabel ? clampText(a.karatLabel, 20) : null,
        goldColor: VALID_GOLD_COLORS.has(String(a.goldColor))
          ? (a.goldColor as GoldColor)
          : null,
        purityPct,
        grossWeightG,
        netGoldWeightG,
        hasReceipt: Boolean(a.hasReceipt),
        invoiceNumber: a.invoiceNumber ? clampText(a.invoiceNumber, 60) : null,
        sellerName: a.sellerName ? clampText(a.sellerName, 80) : null,
        acquiredAt:
          typeof a.acquiredAt === "string" && /^\d{4}-\d{2}-\d{2}$/.test(a.acquiredAt)
            ? a.acquiredAt
            : getWibDateIso(),
        purchasePriceIdr:
          Number.isFinite(purchasePriceIdr) && purchasePriceIdr >= 0
            ? Math.round(purchasePriceIdr)
            : 0,
      },
    };
  } catch {
    return null;
  }
}

export function giftCardToAssetFormInput(
  card: GiftCardPayload,
  brandLabel: string,
  locale: Locale = "id",
): AssetFormInput {
  const isEn = locale === "en";
  const occasionLabel = getGiftOccasionLabels(locale)[card.occasion];
  const deliveryLabel = getGiftDeliveryLabels(locale)[card.delivery];
  const fromPart = card.senderName
    ? isEn
      ? ` from ${card.senderName}`
      : ` dari ${card.senderName}`
    : "";
  const noteLines = [
    `${occasionLabel}${fromPart} (${deliveryLabel}).`,
    card.message ? `"${card.message}"` : "",
  ].filter(Boolean);

  return {
    category: "logam_mulia",
    name: `${brandLabel} ${card.grams}g (${occasionLabel})`,
    status: "owned",
    storageLocationId: null,
    acquiredAt: card.createdDate,
    purchasePriceIdr: card.snapshotIdr,
    makingFeeIdr: 0,
    sellerName: card.senderName || null,
    notes: noteLines.join(" "),
    brand: card.brand,
    series:
      card.delivery === "fisik"
        ? "Gift Series"
        : isEn
          ? "Gold-Value Equivalent"
          : "Setara Nilai Emas",
    serialNumber: null,
    productionYear: Number(card.createdDate.slice(0, 4)),
    packagingIntact: true,
    jewelryType: null,
    karatLabel: "24K",
    goldColor: null,
    invoiceNumber: null,
    purityPct: 99.9,
    grossWeightG: card.grams,
    netGoldWeightG: card.grams,
    hasReceipt: false,
    buybackBasis: "market",
    shopBuybackCutPct: null,
    shopBuybackCutIdr: null,
    isDailyWear: false,
  };
}

export function handoffToAssetFormInput(
  payload: HandoffAssetPayload,
  locale: Locale = "id",
): AssetFormInput {
  const isEn = locale === "en";
  const { asset } = payload;
  const noteParts = [
    payload.senderName
      ? isEn
        ? `Received from ${payload.senderName}.`
        : `Diterima dari ${payload.senderName}.`
      : isEn
        ? "Received via Karatku handoff."
        : "Diterima via serah terima Karatku.",
    payload.note,
  ].filter(Boolean);

  return {
    category: asset.category,
    name: asset.name,
    status: "owned",
    storageLocationId: null,
    acquiredAt: asset.acquiredAt,
    purchasePriceIdr: asset.purchasePriceIdr,
    makingFeeIdr: 0,
    sellerName: asset.sellerName,
    notes: noteParts.join(" "),
    brand: asset.brand,
    series: asset.series,
    serialNumber: asset.serialNumber,
    productionYear: asset.productionYear,
    packagingIntact: asset.packagingIntact,
    jewelryType: asset.jewelryType,
    karatLabel: asset.karatLabel,
    goldColor: asset.goldColor,
    invoiceNumber: asset.invoiceNumber,
    purityPct: asset.purityPct,
    grossWeightG: asset.grossWeightG,
    netGoldWeightG: asset.netGoldWeightG,
    hasReceipt: asset.hasReceipt,
    buybackBasis: "market",
    shopBuybackCutPct: null,
    shopBuybackCutIdr: null,
    isDailyWear: false,
  };
}

export function buildWhatsAppShareUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}
