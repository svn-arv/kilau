import type { FullAsset, StorageLocation } from "./api";

const CSV_HEADERS = [
  "name",
  "category",
  "status",
  "brand",
  "series",
  "serial_number",
  "production_year",
  "packaging_intact",
  "jewelry_type",
  "gold_color",
  "karat_label",
  "purity_pct",
  "gross_weight_g",
  "net_gold_weight_g",
  "has_receipt",
  "invoice_number",
  "buyback_basis",
  "shop_buyback_cut_pct",
  "shop_buyback_cut_idr",
  "is_daily_wear",
  "acquired_at",
  "purchase_price_idr",
  "making_fee_idr",
  "storage_location",
  "seller_name",
  "notes",
  "disposal_type",
  "disposed_at",
  "sale_price_idr",
] as const;

const CSV_FORMULA_PREFIX = /^[=+\-@\t\r]/;

function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) return "";
  let normalized = String(value).replace(/\r?\n/g, " ");
  if (typeof value === "string" && CSV_FORMULA_PREFIX.test(normalized)) {
    normalized = `'${normalized}`;
  }
  if (/[",]/.test(normalized)) {
    return `"${normalized.replace(/"/g, '""')}"`;
  }
  return normalized;
}

export function buildAssetsCsv(
  assets: FullAsset[],
  locations: StorageLocation[],
): string {
  const locById = new Map(locations.map((loc) => [loc.id, loc.name]));
  const rows = assets.map((asset) =>
    [
      asset.name,
      asset.category,
      asset.status,
      asset.details.brand,
      asset.details.series,
      asset.details.serialNumber,
      asset.details.productionYear,
      asset.details.packagingIntact,
      asset.details.jewelryType,
      asset.details.goldColor,
      asset.details.karatLabel,
      asset.details.purityPct,
      asset.details.grossWeightG,
      asset.details.netGoldWeightG,
      asset.details.hasReceipt,
      asset.details.invoiceNumber,
      asset.details.buybackBasis,
      asset.details.shopBuybackCutPct,
      asset.details.shopBuybackCutIdr,
      asset.details.isDailyWear,
      asset.acquiredAt,
      asset.purchasePriceIdr,
      asset.makingFeeIdr,
      asset.storageLocationId ? (locById.get(asset.storageLocationId) ?? "") : "",
      asset.sellerName,
      asset.notes,
      asset.disposal?.disposalType,
      asset.disposal?.disposedAt,
      asset.disposal?.salePriceIdr,
    ]
      .map(escapeCsvCell)
      .join(","),
  );
  return [CSV_HEADERS.join(","), ...rows].join("\n");
}

export function buildAssetsJson(
  assets: FullAsset[],
  locations: StorageLocation[],
): string {
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      locations,
      assets,
    },
    null,
    2,
  );
}

export function downloadTextFile(
  filename: string,
  content: string,
  mimeType: string,
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
