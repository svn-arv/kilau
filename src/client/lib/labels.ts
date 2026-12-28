import type { GoldBrand, PriceSource } from "../../shared/gold";
import type { Locale } from "../../shared/i18n";
import type {
  AssetCategory,
  AssetStatus,
  DisposalType,
  DocType,
  GoldColor,
  JewelryType,
} from "../../shared/portfolio";

export const BRAND_OPTIONS: { value: GoldBrand; label: string }[] = [
  { value: "antam", label: "Antam" },
  { value: "ubs", label: "UBS" },
  { value: "galeri24", label: "Galeri 24" },
  { value: "lotus_archi", label: "Lotus Archi" },
  { value: "minigold", label: "MiniGold" },
  { value: "other", label: "Lainnya" },
];

export const JEWELRY_TYPE_OPTIONS: { value: JewelryType; label: string }[] = [
  { value: "cincin", label: "Cincin" },
  { value: "kalung", label: "Kalung" },
  { value: "gelang", label: "Gelang" },
  { value: "anting", label: "Anting" },
  { value: "liontin", label: "Liontin" },
  { value: "lainnya", label: "Lainnya" },
];

export const JEWELRY_TYPE_LABELS: Record<JewelryType, string> = {
  cincin: "Cincin",
  kalung: "Kalung",
  gelang: "Gelang",
  anting: "Anting",
  liontin: "Liontin",
  lainnya: "Lainnya",
};

const JEWELRY_TYPE_LABELS_EN: Record<JewelryType, string> = {
  cincin: "Ring",
  kalung: "Necklace",
  gelang: "Bracelet",
  anting: "Earrings",
  liontin: "Pendant",
  lainnya: "Other",
};

export const GOLD_COLOR_OPTIONS: { value: GoldColor; label: string; swatch: string }[] = [
  { value: "kuning", label: "Emas Kuning", swatch: "#C9A45C" },
  { value: "putih", label: "Emas Putih", swatch: "#D6D3CE" },
  { value: "rose", label: "Rose Gold", swatch: "#D4A394" },
  { value: "kombinasi", label: "Kombinasi", swatch: "#B59A78" },
];

export const GOLD_COLOR_LABELS: Record<GoldColor, string> = {
  kuning: "Emas Kuning",
  putih: "Emas Putih",
  rose: "Rose Gold",
  kombinasi: "Kombinasi",
};

const GOLD_COLOR_LABELS_EN: Record<GoldColor, string> = {
  kuning: "Yellow Gold",
  putih: "White Gold",
  rose: "Rose Gold",
  kombinasi: "Two-Tone",
};

export const KARAT_OPTIONS = [
  "24K",
  "23K",
  "22K",
  "20K",
  "18K",
  "17K",
  "16K",
  "14K",
  "10K",
  "9K",
  "8K",
  "Custom",
] as const;

export const DOC_TYPE_LABELS: Record<DocType, string> = {
  receipt: "Surat / Kwitansi",
  item_photo: "Foto Barang",
  certificate: "Sertifikat",
};

const DOC_TYPE_LABELS_EN: Record<DocType, string> = {
  receipt: "Receipt / Invoice",
  item_photo: "Item Photo",
  certificate: "Certificate",
};

export const STATUS_LABELS: Record<AssetStatus, string> = {
  owned: "Dimiliki",
  pawned: "Digadai",
  sold: "Terjual",
  gifted: "Dihibahkan",
};

const STATUS_LABELS_EN: Record<AssetStatus, string> = {
  owned: "Owned",
  pawned: "Pawned",
  sold: "Sold",
  gifted: "Gifted",
};

export const CATEGORY_LABELS: Record<AssetCategory, string> = {
  logam_mulia: "Logam Mulia",
  perhiasan: "Perhiasan",
};

const CATEGORY_LABELS_EN: Record<AssetCategory, string> = {
  logam_mulia: "Gold Bar",
  perhiasan: "Jewelry",
};

export const DISPOSAL_LABELS: Record<DisposalType, string> = {
  sold: "Dijual / Cairkan",
  gifted: "Dihibahkan",
  lost: "Hilang",
};

const DISPOSAL_LABELS_EN: Record<DisposalType, string> = {
  sold: "Sold / Cashed Out",
  gifted: "Gifted",
  lost: "Lost",
};

export const BRAND_LABELS: Record<GoldBrand, string> = {
  antam: "Antam",
  ubs: "UBS",
  galeri24: "Galeri 24",
  lotus_archi: "Lotus Archi",
  minigold: "MiniGold",
  other: "Lainnya",
};

const BRAND_LABELS_EN: Record<GoldBrand, string> = {
  antam: "Antam",
  ubs: "UBS",
  galeri24: "Galeri 24",
  lotus_archi: "Lotus Archi",
  minigold: "MiniGold",
  other: "Other",
};

export const PRICE_SOURCE_LABELS: Record<PriceSource, string> = {
  antam: "Antam",
  ubs: "UBS",
  galeri24: "Galeri 24",
  lotus_archi: "Lotus Archi",
  minigold: "MiniGold",
  other: "Lainnya",
  spot_xau_idr: "Spot XAU/IDR",
  manual: "Manual",
};

const PRICE_SOURCE_LABELS_EN: Record<PriceSource, string> = {
  antam: "Antam",
  ubs: "UBS",
  galeri24: "Galeri 24",
  lotus_archi: "Lotus Archi",
  minigold: "MiniGold",
  other: "Other",
  spot_xau_idr: "Spot XAU/IDR",
  manual: "Manual",
};

export function getBrandLabels(locale: Locale = "id"): Record<GoldBrand, string> {
  return locale === "en" ? BRAND_LABELS_EN : BRAND_LABELS;
}

export function getBrandOptions(
  locale: Locale = "id",
): { value: GoldBrand; label: string }[] {
  const labels = getBrandLabels(locale);
  return BRAND_OPTIONS.map((opt) => ({ value: opt.value, label: labels[opt.value] }));
}

export function getJewelryTypeLabels(
  locale: Locale = "id",
): Record<JewelryType, string> {
  return locale === "en" ? JEWELRY_TYPE_LABELS_EN : JEWELRY_TYPE_LABELS;
}

export function getJewelryTypeOptions(
  locale: Locale = "id",
): { value: JewelryType; label: string }[] {
  const labels = getJewelryTypeLabels(locale);
  return JEWELRY_TYPE_OPTIONS.map((opt) => ({
    value: opt.value,
    label: labels[opt.value],
  }));
}

export function getGoldColorLabels(
  locale: Locale = "id",
): Record<GoldColor, string> {
  return locale === "en" ? GOLD_COLOR_LABELS_EN : GOLD_COLOR_LABELS;
}

export function getGoldColorOptions(
  locale: Locale = "id",
): { value: GoldColor; label: string; swatch: string }[] {
  const labels = getGoldColorLabels(locale);
  return GOLD_COLOR_OPTIONS.map((opt) => ({
    ...opt,
    label: labels[opt.value],
  }));
}

export function getDocTypeLabels(locale: Locale = "id"): Record<DocType, string> {
  return locale === "en" ? DOC_TYPE_LABELS_EN : DOC_TYPE_LABELS;
}

export function getStatusLabels(
  locale: Locale = "id",
): Record<AssetStatus, string> {
  return locale === "en" ? STATUS_LABELS_EN : STATUS_LABELS;
}

export function getCategoryLabels(
  locale: Locale = "id",
): Record<AssetCategory, string> {
  return locale === "en" ? CATEGORY_LABELS_EN : CATEGORY_LABELS;
}

export function getDisposalLabels(
  locale: Locale = "id",
): Record<DisposalType, string> {
  return locale === "en" ? DISPOSAL_LABELS_EN : DISPOSAL_LABELS;
}

export function getPriceSourceLabels(
  locale: Locale = "id",
): Record<PriceSource, string> {
  return locale === "en" ? PRICE_SOURCE_LABELS_EN : PRICE_SOURCE_LABELS;
}
