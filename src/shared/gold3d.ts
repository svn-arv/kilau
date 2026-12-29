import type { GoldBrand } from "./gold";
import type { Locale } from "./i18n";
import type { AssetCategory, AssetStatus, GoldColor, JewelryType } from "./portfolio";

export type Gold3DObjectKind =
  | "bar"
  | "ring"
  | "bracelet"
  | "necklace"
  | "pendant"
  | "earrings"
  | "medallion";

export type Gold3DFinish = "yellow" | "white" | "rose" | "two_tone";

export type StudioLightPreset = "obsidian" | "champagne" | "gallery";

export interface Gold3DAssetLike {
  id: string;
  name: string;
  category: AssetCategory;
  status: AssetStatus;
  details: {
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
  };
}

export interface Gold3DBarDimensions {
  width: number;
  height: number;
  depth: number;
  bevel: number;
}

export interface Gold3DEngravings {
  brandLine: string;
  weightLine: string;
  finenessLine: string;
  serialLine: string;
  hallmarkLine: string;
}

export interface Gold3DSpec {
  assetId: string;
  name: string;
  kind: Gold3DObjectKind;
  finish: Gold3DFinish;
  primaryHex: string;
  secondaryHex: string;
  metalness: number;
  roughness: number;
  scale: number;
  barDimensions: Gold3DBarDimensions;
  hasCertiCard: boolean;
  brandTitle: string;
  cardPrimaryHex: string;
  cardAccentHex: string;
  karatText: string;
  weightGrams: number;
  engravings: Gold3DEngravings;
}

const BRAND_PALETTE: Record<
  GoldBrand | "other",
  { title: string; cardPrimaryHex: string; cardAccentHex: string }
> = {
  antam: { title: "ANTAM", cardPrimaryHex: "#1b1517", cardAccentHex: "#d4af5e" },
  ubs: { title: "UBS", cardPrimaryHex: "#112136", cardAccentHex: "#d7b55a" },
  galeri24: { title: "GALERI 24", cardPrimaryHex: "#102e25", cardAccentHex: "#cca654" },
  lotus_archi: { title: "LOTUS ARCHI", cardPrimaryHex: "#291522", cardAccentHex: "#e2b790" },
  minigold: { title: "MINIGOLD", cardPrimaryHex: "#271c12", cardAccentHex: "#dfa944" },
  other: { title: "FINE GOLD", cardPrimaryHex: "#1f1b1c", cardAccentHex: "#e4b4ad" },
};

function resolveKind(asset: Gold3DAssetLike): Gold3DObjectKind {
  if (asset.category === "logam_mulia") {
    return "bar";
  }
  switch (asset.details.jewelryType) {
    case "cincin":
      return "ring";
    case "gelang":
      return "bracelet";
    case "kalung":
      return "necklace";
    case "liontin":
      return "pendant";
    case "anting":
      return "earrings";
    case "lainnya":
    default:
      return "medallion";
  }
}

function resolveFinish(asset: Gold3DAssetLike): Gold3DFinish {
  if (asset.category === "logam_mulia") {
    return "yellow";
  }
  switch (asset.details.goldColor) {
    case "putih":
      return "white";
    case "rose":
      return "rose";
    case "kombinasi":
      return "two_tone";
    case "kuning":
    default:
      return "yellow";
  }
}

function resolveGoldYellowHex(purityPct: number): string {
  if (purityPct >= 95) {
    return "#f5c759"; // 24K rich sovereign gold
  }
  if (purityPct >= 70) {
    return "#ecc66b"; // 18K warm gold
  }
  return "#e4c47f"; // 8K-14K softer champagne gold
}

function resolvePaletteForFinish(
  finish: Gold3DFinish,
  purityPct: number,
): { primaryHex: string; secondaryHex: string } {
  const yellowHex = resolveGoldYellowHex(purityPct);
  switch (finish) {
    case "white":
      return { primaryHex: "#e5e5e8", secondaryHex: "#f4f4f6" };
    case "rose":
      return { primaryHex: "#e3a496", secondaryHex: "#f0c1b6" };
    case "two_tone":
      return { primaryHex: yellowHex, secondaryHex: "#e5e5e8" };
    case "yellow":
    default:
      return { primaryHex: yellowHex, secondaryHex: "#fae09e" };
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function formatWeightCompact(grams: number): string {
  const safe = Number.isFinite(grams) && grams > 0 ? grams : 1;
  const formatted =
    safe >= 10 && Number.isInteger(safe)
      ? String(safe)
      : Number(safe.toFixed(safe < 1 ? 3 : 2)).toString();
  return `${formatted} g`;
}

function computeBarDimensions(weightG: number): Gold3DBarDimensions {
  const safe = clamp(Number.isFinite(weightG) && weightG > 0 ? weightG : 1, 0.05, 1000);
  // Log progression so 0.1g wafer, 1g-10g ingot, and 25g-100g+ cast bars feel distinct yet framed.
  const t = clamp((Math.log10(safe) - Math.log10(0.1)) / (Math.log10(100) - Math.log10(0.1)), 0, 1);
  if (safe <= 0.5) {
    const subT = clamp(safe / 0.5, 0, 1);
    return {
      width: 0.78 + subT * 0.14,
      height: 1.24 + subT * 0.18,
      depth: 0.055 + subT * 0.025,
      bevel: 0.018 + subT * 0.008,
    };
  }
  return {
    width: 0.94 + t * 0.42,
    height: 1.48 + t * 0.52,
    depth: 0.095 + Math.pow(t, 1.35) * 0.285,
    bevel: 0.028 + t * 0.036,
  };
}

function computeScale(weightG: number, kind: Gold3DObjectKind): number {
  const safe = clamp(Number.isFinite(weightG) && weightG > 0 ? weightG : 1, 0.1, 250);
  const t = clamp((Math.log10(safe) + 1) / 3.4, 0, 1);
  const base = 0.86 + t * 0.32;
  if (kind === "bar") {
    // Bar geometry itself carries primary weight proportionality.
    return clamp(0.92 + t * 0.14, 0.86, 1.18);
  }
  return clamp(base, 0.86, 1.18);
}

function computeFinenessLine(purityPct: number): string {
  if (purityPct >= 99) return "999.9";
  const rounded = clamp(Math.round(purityPct * 10), 100, 999);
  return String(rounded);
}

function computeKaratText(asset: Gold3DAssetLike): string {
  if (asset.details.karatLabel && asset.details.karatLabel.trim().length > 0) {
    return asset.details.karatLabel.trim();
  }
  if (asset.details.purityPct >= 99) return "24K";
  const approxK = Math.round((asset.details.purityPct / 100) * 24);
  return `${clamp(approxK, 1, 24)}K`;
}

export function buildGold3DSpec(asset: Gold3DAssetLike): Gold3DSpec {
  const kind = resolveKind(asset);
  const finish = resolveFinish(asset);
  const purityPct = Number.isFinite(asset.details.purityPct)
    ? clamp(asset.details.purityPct, 1, 100)
    : asset.category === "logam_mulia"
      ? 99.99
      : 75;
  const { primaryHex, secondaryHex } = resolvePaletteForFinish(finish, purityPct);
  const brandKey = asset.details.brand ?? "other";
  const brandMeta = BRAND_PALETTE[brandKey] ?? BRAND_PALETTE.other;
  const grossWeightG =
    Number.isFinite(asset.details.grossWeightG) && asset.details.grossWeightG > 0
      ? asset.details.grossWeightG
      : Number.isFinite(asset.details.netGoldWeightG) && asset.details.netGoldWeightG > 0
        ? asset.details.netGoldWeightG
        : 1;
  const hasCertiCard =
    asset.category === "logam_mulia" && asset.details.packagingIntact === true;
  const karatText = computeKaratText(asset);
  const weightLine = formatWeightCompact(grossWeightG);
  const finenessLine = computeFinenessLine(purityPct);
  const rawSerial = asset.details.serialNumber?.trim();
  const serialLine =
    rawSerial && rawSerial.length > 0
      ? rawSerial.toUpperCase().slice(0, 18)
      : asset.details.productionYear
        ? `CERT · ${asset.details.productionYear}`
        : `ID · ${asset.id.replace(/[^a-zA-Z0-9]/g, "").toUpperCase().slice(0, 8) || "KARATKU"}`;

  const hallmarkLine =
    asset.category === "logam_mulia"
      ? `FINE GOLD ${finenessLine}`
      : `${karatText} · ${finenessLine}`;

  return {
    assetId: asset.id,
    name: asset.name,
    kind,
    finish,
    primaryHex,
    secondaryHex,
    metalness: kind === "bar" ? 0.95 : 0.97,
    roughness: kind === "bar" ? 0.22 : 0.14,
    scale: computeScale(grossWeightG, kind),
    barDimensions: computeBarDimensions(grossWeightG),
    hasCertiCard,
    brandTitle: asset.category === "logam_mulia" ? brandMeta.title : karatText,
    cardPrimaryHex: brandMeta.cardPrimaryHex,
    cardAccentHex: brandMeta.cardAccentHex,
    karatText,
    weightGrams: grossWeightG,
    engravings: {
      brandLine: asset.category === "logam_mulia" ? brandMeta.title : "KARATKU",
      weightLine,
      finenessLine,
      serialLine,
      hallmarkLine,
    },
  };
}

export function getGold3DKindLabel(kind: Gold3DObjectKind, locale: Locale): string {
  if (locale === "en") {
    switch (kind) {
      case "bar":
        return "Gold Bar";
      case "ring":
        return "Ring";
      case "bracelet":
        return "Bracelet";
      case "necklace":
        return "Necklace";
      case "pendant":
        return "Pendant";
      case "earrings":
        return "Earrings";
      case "medallion":
        return "Medallion";
    }
  }
  switch (kind) {
    case "bar":
      return "Logam Mulia";
    case "ring":
      return "Cincin";
    case "bracelet":
      return "Gelang";
    case "necklace":
      return "Kalung";
    case "pendant":
      return "Liontin";
    case "earrings":
      return "Anting";
    case "medallion":
      return "Medalion";
  }
}

export function getGold3DFinishLabel(finish: Gold3DFinish, locale: Locale): string {
  if (locale === "en") {
    switch (finish) {
      case "yellow":
        return "Yellow Gold";
      case "white":
        return "White Gold";
      case "rose":
        return "Rose Gold";
      case "two_tone":
        return "Two-Tone";
    }
  }
  switch (finish) {
    case "yellow":
      return "Emas Kuning";
    case "white":
      return "Emas Putih";
    case "rose":
      return "Rose Gold";
    case "two_tone":
      return "Kombinasi";
  }
}
