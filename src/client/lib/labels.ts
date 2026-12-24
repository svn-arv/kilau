import type { GoldBrand, PriceSource } from "../../shared/gold";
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

export const STATUS_LABELS: Record<AssetStatus, string> = {
  owned: "Dimiliki",
  pawned: "Digadai",
  sold: "Terjual",
  gifted: "Dihibahkan",
};

export const CATEGORY_LABELS: Record<AssetCategory, string> = {
  logam_mulia: "Logam Mulia",
  perhiasan: "Perhiasan",
};

export const DISPOSAL_LABELS: Record<DisposalType, string> = {
  sold: "Dijual / Cairkan",
  gifted: "Dihibahkan",
  lost: "Hilang",
};

export const BRAND_LABELS: Record<GoldBrand, string> = {
  antam: "Antam",
  ubs: "UBS",
  galeri24: "Galeri 24",
  lotus_archi: "Lotus Archi",
  minigold: "MiniGold",
  other: "Lainnya",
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
