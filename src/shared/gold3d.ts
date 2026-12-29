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

export type JewelryBoxSlotType = "ring_roll" | "bar_well" | "cushion";

export interface JewelryBoxSlot {
  assetId: string;
  spec: Gold3DSpec;
  slotType: JewelryBoxSlotType;
  x: number;
  z: number;
  slotWidth: number;
  slotDepth: number;
  fitScale: number;
}

export interface JewelryBoxLayout {
  boxWidth: number;
  boxDepth: number;
  trayWidth: number;
  trayDepth: number;
  columns: number;
  rows: number;
  slots: JewelryBoxSlot[];
}

function resolveSlotType(spec: Gold3DSpec): JewelryBoxSlotType {
  if (spec.kind === "ring") return "ring_roll";
  if (spec.kind === "bar") return "bar_well";
  return "cushion";
}

function resolveSlotFitScale(
  spec: Gold3DSpec,
  slotWidth: number,
  slotDepth: number,
): number {
  const usableW = slotWidth * 0.78;
  const usableD = slotDepth * 0.78;

  if (spec.kind === "bar") {
    const baseW = (spec.barDimensions.width + spec.barDimensions.bevel * 2) * spec.scale;
    const baseH = (spec.barDimensions.height + spec.barDimensions.bevel * 2) * spec.scale;
    return clamp(Math.min(usableW / Math.max(0.2, baseW), usableD / Math.max(0.2, baseH)), 0.35, 0.95);
  }
  if (spec.kind === "bracelet") {
    return clamp(Math.min(usableW / 2.65, usableD / 2.25), 0.34, 0.78);
  }
  if (spec.kind === "necklace" || spec.kind === "pendant") {
    return clamp(Math.min(usableW / 2.2, usableD / 2.45), 0.35, 0.8);
  }
  if (spec.kind === "earrings") {
    return clamp(Math.min(usableW / 2.55, usableD / 2.2), 0.35, 0.82);
  }
  if (spec.kind === "ring") {
    return clamp(Math.min(usableW / 2.0, usableD / 2.0), 0.38, 0.82);
  }
  // medallion
  return clamp(Math.min(usableW / 2.25, usableD / 2.25), 0.36, 0.82);
}

const SLOT_GROUP_ORDER: Record<JewelryBoxSlotType, number> = {
  bar_well: 0,
  ring_roll: 1,
  cushion: 2,
};

export function computeJewelryBoxLayout(specs: Gold3DSpec[]): JewelryBoxLayout {
  if (specs.length === 0) {
    return {
      boxWidth: 4.8,
      boxDepth: 3.4,
      trayWidth: 4.24,
      trayDepth: 2.84,
      columns: 0,
      rows: 0,
      slots: [],
    };
  }

  // Group thoughtfully (bars in bullion wells, rings in ring rolls, other jewelry on cushions)
  const ordered = [...specs].sort(
    (a, b) => SLOT_GROUP_ORDER[resolveSlotType(a)] - SLOT_GROUP_ORDER[resolveSlotType(b)],
  );

  const count = ordered.length;
  let columns: number;
  let rows: number;
  let slotWidth: number;
  let slotDepth: number;

  if (count === 1) {
    columns = 1;
    rows = 1;
    slotWidth = 2.3;
    slotDepth = 2.2;
  } else if (count === 2) {
    columns = 2;
    rows = 1;
    slotWidth = 2.05;
    slotDepth = 2.15;
  } else if (count === 3) {
    columns = 3;
    rows = 1;
    slotWidth = 1.88;
    slotDepth = 2.08;
  } else if (count === 4) {
    columns = 2;
    rows = 2;
    slotWidth = 1.98;
    slotDepth = 1.95;
  } else if (count <= 6) {
    columns = 3;
    rows = 2;
    slotWidth = 1.82;
    slotDepth = 1.85;
  } else if (count <= 9) {
    columns = 3;
    rows = 3;
    slotWidth = 1.72;
    slotDepth = 1.75;
  } else if (count <= 12) {
    columns = 4;
    rows = 3;
    slotWidth = 1.62;
    slotDepth = 1.68;
  } else if (count <= 16) {
    columns = 4;
    rows = 4;
    slotWidth = 1.56;
    slotDepth = 1.58;
  } else {
    columns = 5;
    rows = Math.ceil(count / 5);
    slotWidth = 1.48;
    slotDepth = 1.52;
  }

  const gap = 0.16;
  const pad = 0.24;
  const trayWidth = columns * slotWidth + (columns - 1) * gap + pad * 2;
  const trayDepth = rows * slotDepth + (rows - 1) * gap + pad * 2;

  const gridTotalW = columns * slotWidth + (columns - 1) * gap;
  const gridTotalD = rows * slotDepth + (rows - 1) * gap;

  const slots: JewelryBoxSlot[] = ordered.map((spec, index) => {
    const col = index % columns;
    const row = Math.floor(index / columns);
    const x = -gridTotalW / 2 + slotWidth / 2 + col * (slotWidth + gap);
    const z = -gridTotalD / 2 + slotDepth / 2 + row * (slotDepth + gap);
    const slotType = resolveSlotType(spec);
    return {
      assetId: spec.assetId,
      spec,
      slotType,
      x,
      z,
      slotWidth,
      slotDepth,
      fitScale: resolveSlotFitScale(spec, slotWidth, slotDepth),
    };
  });

  return {
    boxWidth: trayWidth + 0.56,
    boxDepth: trayDepth + 0.56,
    trayWidth,
    trayDepth,
    columns,
    rows,
    slots,
  };
}

