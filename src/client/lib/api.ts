import type { Database } from "../../shared/database.types";
import type {
  BuybackBasis,
  GoldBrand,
  GoldPriceSnapshot,
  PriceSource,
} from "../../shared/gold";
import type {
  AssetCategory,
  AssetRecord,
  AssetStatus,
  DisposalType,
  DocType,
  GoldColor,
  JewelryType,
} from "../../shared/portfolio";
import { compressImageIfNeeded } from "./image";
import { supabase } from "./supabase";

export type UserProfile = Database["public"]["Tables"]["users"]["Row"];
export type StorageLocation =
  Database["public"]["Tables"]["storage_locations"]["Row"];
export type AssetDocumentRow =
  Database["public"]["Tables"]["asset_documents"]["Row"];
export type AssetDisposalRow =
  Database["public"]["Tables"]["asset_disposals"]["Row"];
export type GoldDetailsRow =
  Database["public"]["Tables"]["gold_details"]["Row"];

export interface FullAsset extends AssetRecord {
  storageLocationId: string | null;
  sellerName: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  details: AssetRecord["details"] & {
    series: string | null;
    serialNumber: string | null;
    productionYear: number | null;
    packagingIntact: boolean;
    jewelryType: JewelryType | null;
    karatLabel: string | null;
    goldColor: GoldColor | null;
    invoiceNumber: string | null;
    buybackBasis: BuybackBasis;
    shopBuybackCutIdr: number | null;
  };
  documents: AssetDocumentRow[];
  disposal: (NonNullable<AssetRecord["disposal"]> & {
    id: string;
    buyerName: string | null;
    notes: string | null;
  }) | null;
}

export interface PriceSnapshotRow extends GoldPriceSnapshot {
  priceDate: string;
  fetchedAt: string;
}

export interface PendingDocument {
  id: string;
  docType: DocType;
  file: File;
}

export interface AssetFormInput {
  category: AssetCategory;
  name: string;
  status: AssetStatus;
  storageLocationId: string | null;
  acquiredAt: string;
  purchasePriceIdr: number;
  makingFeeIdr: number;
  sellerName: string | null;
  notes: string | null;
  brand: GoldBrand | null;
  series: string | null;
  serialNumber: string | null;
  productionYear: number | null;
  packagingIntact: boolean;
  jewelryType: JewelryType | null;
  karatLabel: string | null;
  goldColor: GoldColor | null;
  invoiceNumber: string | null;
  purityPct: number;
  grossWeightG: number;
  netGoldWeightG: number;
  hasReceipt: boolean;
  buybackBasis: BuybackBasis;
  shopBuybackCutPct: number | null;
  shopBuybackCutIdr: number | null;
  isDailyWear: boolean;
  pendingDocuments?: PendingDocument[];
}

const ASSET_BUCKET = "asset-documents";

function requireClient() {
  if (!supabase) {
    throw new Error("Supabase belum terhubung.");
  }
  return supabase;
}

export async function fetchProfile(userId: string): Promise<UserProfile> {
  const client = requireClient();
  const { data, error } = await client
    .from("users")
    .select("*")
    .eq("id", userId)
    .single();
  if (error) throw error;
  return data;
}

export type SubscriptionRow =
  Database["public"]["Tables"]["subscriptions"]["Row"];
export type PriceAlertRow =
  Database["public"]["Tables"]["price_alerts"]["Row"];

export async function fetchSubscription(
  userId: string,
): Promise<SubscriptionRow | null> {
  const client = requireClient();
  const { data, error } = await client
    .from("subscriptions")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function fetchPriceAlerts(): Promise<PriceAlertRow[]> {
  const client = requireClient();
  const { data, error } = await client
    .from("price_alerts")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data ?? [];
}

export async function createPriceAlert(input: {
  userId: string;
  source: "antam" | "ubs" | "galeri24" | "spot_xau_idr";
  denominationG: number | null;
  targetBuybackIdr: number;
  direction: "above" | "below";
}): Promise<PriceAlertRow> {
  const client = requireClient();
  const { data, error } = await client
    .from("price_alerts")
    .insert({
      user_id: input.userId,
      source: input.source,
      denomination_g: input.denominationG,
      target_buyback_idr: input.targetBuybackIdr,
      direction: input.direction,
    })
    .select("*")
    .single();
  if (error) throw error;
  return data;
}

export async function deletePriceAlert(id: string): Promise<void> {
  const client = requireClient();
  const { error } = await client.from("price_alerts").delete().eq("id", id);
  if (error) throw error;
}

export async function updateProfile(
  userId: string,
  patch: Database["public"]["Tables"]["users"]["Update"],
): Promise<UserProfile> {
  const client = requireClient();
  const { data, error } = await client
    .from("users")
    .update(patch)
    .eq("id", userId)
    .select("*")
    .single();
  if (error) throw error;
  return data;
}

export async function fetchStorageLocations(): Promise<StorageLocation[]> {
  const client = requireClient();
  const { data, error } = await client
    .from("storage_locations")
    .select("*")
    .order("name", { ascending: true });
  if (error) throw error;
  return data;
}

export async function createStorageLocation(
  userId: string,
  name: string,
  note: string | null,
): Promise<StorageLocation> {
  const client = requireClient();
  const { data, error } = await client
    .from("storage_locations")
    .insert({ user_id: userId, name: name.trim(), note: note?.trim() || null })
    .select("*")
    .single();
  if (error) throw error;
  return data;
}

export async function deleteStorageLocation(id: string): Promise<void> {
  const client = requireClient();
  const { error } = await client
    .from("storage_locations")
    .delete()
    .eq("id", id);
  if (error) throw error;
}

export function mapAssetRow(
  row: Database["public"]["Tables"]["assets"]["Row"] & {
    gold_details: GoldDetailsRow | GoldDetailsRow[] | null;
    asset_documents: AssetDocumentRow[] | null;
    asset_disposals: AssetDisposalRow[] | null;
  },
): FullAsset | null {
  const rawDetails = Array.isArray(row.gold_details)
    ? row.gold_details[0]
    : row.gold_details;
  if (!rawDetails) return null;

  const latestDisposal = (row.asset_disposals ?? [])
    .slice()
    .sort((a, b) => b.disposed_at.localeCompare(a.disposed_at))[0];

  return {
    id: row.id,
    category: row.category as AssetCategory,
    name: row.name,
    status: row.status as AssetStatus,
    storageLocationId: row.storage_location_id,
    acquiredAt: row.acquired_at,
    purchasePriceIdr: Number(row.purchase_price_idr),
    makingFeeIdr: Number(row.making_fee_idr),
    sellerName: row.seller_name,
    notes: row.notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    details: {
      brand: (rawDetails.brand as GoldBrand | null) ?? null,
      series: rawDetails.series,
      serialNumber: rawDetails.serial_number,
      productionYear: rawDetails.production_year,
      packagingIntact: rawDetails.packaging_intact,
      jewelryType: (rawDetails.jewelry_type as JewelryType | null) ?? null,
      karatLabel: rawDetails.karat_label,
      goldColor: (rawDetails.gold_color as GoldColor | null) ?? null,
      invoiceNumber: rawDetails.invoice_number,
      purityPct: Number(rawDetails.purity_pct),
      grossWeightG: Number(rawDetails.gross_weight_g),
      netGoldWeightG: Number(rawDetails.net_gold_weight_g),
      hasReceipt: rawDetails.has_receipt,
      buybackBasis: (rawDetails.buyback_basis as BuybackBasis) || "market",
      shopBuybackCutPct:
        rawDetails.shop_buyback_cut_pct === null
          ? null
          : Number(rawDetails.shop_buyback_cut_pct),
      shopBuybackCutIdr:
        rawDetails.shop_buyback_cut_idr === null
          ? null
          : Number(rawDetails.shop_buyback_cut_idr),
      isDailyWear: rawDetails.is_daily_wear,
    },
    documents: row.asset_documents ?? [],
    disposal: latestDisposal
      ? {
          id: latestDisposal.id,
          disposalType: latestDisposal.disposal_type as DisposalType,
          disposedAt: latestDisposal.disposed_at,
          salePriceIdr: Number(latestDisposal.sale_price_idr),
          buyerName: latestDisposal.buyer_name,
          notes: latestDisposal.notes,
        }
      : null,
  };
}

export async function fetchAssets(): Promise<FullAsset[]> {
  const client = requireClient();
  const { data, error } = await client
    .from("assets")
    .select("*, gold_details(*), asset_documents(*), asset_disposals(*)")
    .order("created_at", { ascending: false });
  if (error) throw error;

  return (data ?? [])
    .map(mapAssetRow)
    .filter((item): item is FullAsset => item !== null);
}

export async function createAsset(
  userId: string,
  input: AssetFormInput,
): Promise<{ assetId: string; uploadErrors: string[] }> {
  const client = requireClient();
  const { data: asset, error: assetErr } = await client
    .from("assets")
    .insert({
      user_id: userId,
      category: input.category,
      name: input.name.trim(),
      status: input.status,
      storage_location_id: input.storageLocationId,
      acquired_at: input.acquiredAt,
      purchase_price_idr: input.purchasePriceIdr,
      making_fee_idr: input.makingFeeIdr,
      seller_name: input.sellerName?.trim() || null,
      notes: input.notes?.trim() || null,
    })
    .select("id")
    .single();
  if (assetErr) throw assetErr;

  const { error: detailsErr } = await client.from("gold_details").insert({
    asset_id: asset.id,
    brand: input.category === "logam_mulia" ? input.brand : null,
    series:
      input.category === "logam_mulia" ? input.series?.trim() || null : null,
    serial_number:
      input.category === "logam_mulia"
        ? input.serialNumber?.trim() || null
        : null,
    production_year:
      input.category === "logam_mulia" ? input.productionYear : null,
    packaging_intact:
      input.category === "logam_mulia" ? input.packagingIntact : true,
    jewelry_type: input.category === "perhiasan" ? input.jewelryType : null,
    karat_label: input.karatLabel,
    gold_color: input.category === "perhiasan" ? input.goldColor : null,
    invoice_number: input.invoiceNumber?.trim() || null,
    purity_pct: input.purityPct,
    gross_weight_g: input.grossWeightG,
    net_gold_weight_g: input.netGoldWeightG,
    has_receipt: input.hasReceipt,
    buyback_basis:
      input.category === "perhiasan" ? input.buybackBasis : "market",
    shop_buyback_cut_pct:
      input.category === "perhiasan" ? input.shopBuybackCutPct : null,
    shop_buyback_cut_idr:
      input.category === "perhiasan" ? input.shopBuybackCutIdr : null,
    is_daily_wear: input.category === "perhiasan" ? input.isDailyWear : false,
  });
  if (detailsErr) {
    await client.from("assets").delete().eq("id", asset.id);
    throw detailsErr;
  }

  const uploadErrors = await uploadPendingDocuments(
    userId,
    asset.id,
    input.pendingDocuments ?? [],
  );

  return { assetId: asset.id, uploadErrors };
}

export async function updateAsset(
  userId: string,
  assetId: string,
  input: AssetFormInput,
): Promise<{ uploadErrors: string[] }> {
  const client = requireClient();
  const { error: assetErr } = await client
    .from("assets")
    .update({
      category: input.category,
      name: input.name.trim(),
      status: input.status,
      storage_location_id: input.storageLocationId,
      acquired_at: input.acquiredAt,
      purchase_price_idr: input.purchasePriceIdr,
      making_fee_idr: input.makingFeeIdr,
      seller_name: input.sellerName?.trim() || null,
      notes: input.notes?.trim() || null,
    })
    .eq("id", assetId);
  if (assetErr) throw assetErr;

  const { error: detailsErr } = await client
    .from("gold_details")
    .update({
      brand: input.category === "logam_mulia" ? input.brand : null,
      series:
        input.category === "logam_mulia" ? input.series?.trim() || null : null,
      serial_number:
        input.category === "logam_mulia"
          ? input.serialNumber?.trim() || null
          : null,
      production_year:
        input.category === "logam_mulia" ? input.productionYear : null,
      packaging_intact:
        input.category === "logam_mulia" ? input.packagingIntact : true,
      jewelry_type: input.category === "perhiasan" ? input.jewelryType : null,
      karat_label: input.karatLabel,
      gold_color: input.category === "perhiasan" ? input.goldColor : null,
      invoice_number: input.invoiceNumber?.trim() || null,
      purity_pct: input.purityPct,
      gross_weight_g: input.grossWeightG,
      net_gold_weight_g: input.netGoldWeightG,
      has_receipt: input.hasReceipt,
      buyback_basis:
        input.category === "perhiasan" ? input.buybackBasis : "market",
      shop_buyback_cut_pct:
        input.category === "perhiasan" ? input.shopBuybackCutPct : null,
      shop_buyback_cut_idr:
        input.category === "perhiasan" ? input.shopBuybackCutIdr : null,
      is_daily_wear: input.category === "perhiasan" ? input.isDailyWear : false,
    })
    .eq("asset_id", assetId);
  if (detailsErr) throw detailsErr;

  const uploadErrors = await uploadPendingDocuments(
    userId,
    assetId,
    input.pendingDocuments ?? [],
  );

  return { uploadErrors };
}

async function uploadPendingDocuments(
  userId: string,
  assetId: string,
  pending: PendingDocument[],
): Promise<string[]> {
  const errors: string[] = [];
  for (const item of pending) {
    try {
      await uploadAssetDocument(userId, assetId, item.docType, item.file);
    } catch (err) {
      errors.push(
        `${item.file.name}: ${err instanceof Error ? err.message : "gagal unggah"}`,
      );
    }
  }
  return errors;
}

export async function deleteAsset(asset: FullAsset): Promise<void> {
  const client = requireClient();
  const paths = asset.documents.map((doc) => doc.storage_path);
  if (paths.length > 0) {
    await client.storage.from(ASSET_BUCKET).remove(paths);
  }
  const { error } = await client.from("assets").delete().eq("id", asset.id);
  if (error) throw error;
}

export function extractFileExtension(
  filename: string,
  mimeType?: string,
): string {
  const trimmed = filename.trim();
  const dotIndex = trimmed.lastIndexOf(".");
  if (dotIndex > 0 && dotIndex < trimmed.length - 1) {
    const ext = trimmed
      .slice(dotIndex + 1)
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "");
    if (ext) return ext;
  }
  if (mimeType === "application/pdf") return "pdf";
  if (mimeType === "image/png") return "png";
  if (mimeType === "image/webp") return "webp";
  return "jpg";
}

export async function uploadAssetDocument(
  userId: string,
  assetId: string,
  docType: DocType,
  rawFile: File,
): Promise<AssetDocumentRow> {
  const client = requireClient();
  const file = await compressImageIfNeeded(rawFile);
  const ext = extractFileExtension(file.name, file.type);
  const storagePath = `${userId}/${assetId}/${docType}-${crypto.randomUUID()}.${ext}`;

  const { error: uploadErr } = await client.storage
    .from(ASSET_BUCKET)
    .upload(storagePath, file, {
      contentType: file.type || "image/jpeg",
      upsert: false,
    });
  if (uploadErr) throw uploadErr;

  const { data, error: rowErr } = await client
    .from("asset_documents")
    .insert({
      asset_id: assetId,
      doc_type: docType,
      storage_path: storagePath,
    })
    .select("*")
    .single();
  if (rowErr) {
    await client.storage.from(ASSET_BUCKET).remove([storagePath]);
    throw rowErr;
  }

  return data;
}

export async function getSignedDocumentUrl(
  storagePath: string,
): Promise<string> {
  const client = requireClient();
  const { data, error } = await client.storage
    .from(ASSET_BUCKET)
    .createSignedUrl(storagePath, 60 * 30);
  if (error) throw error;
  return data.signedUrl;
}

export async function deleteAssetDocument(
  doc: AssetDocumentRow,
): Promise<void> {
  const client = requireClient();
  const { error: storageErr } = await client.storage
    .from(ASSET_BUCKET)
    .remove([doc.storage_path]);
  if (storageErr) throw storageErr;

  const { error } = await client
    .from("asset_documents")
    .delete()
    .eq("id", doc.id);
  if (error) throw error;
}

export async function recordDisposal(
  assetId: string,
  input: {
    disposedAt: string;
    disposalType: DisposalType;
    salePriceIdr: number;
    buyerName: string | null;
    notes: string | null;
  },
): Promise<void> {
  const client = requireClient();
  const { error: insertErr } = await client.from("asset_disposals").insert({
    asset_id: assetId,
    disposed_at: input.disposedAt,
    disposal_type: input.disposalType,
    sale_price_idr: input.salePriceIdr,
    buyer_name: input.buyerName?.trim() || null,
    notes: input.notes?.trim() || null,
  });
  if (insertErr) throw insertErr;

  const nextStatus: AssetStatus =
    input.disposalType === "gifted" ? "gifted" : "sold";
  const { error: updateErr } = await client
    .from("assets")
    .update({ status: nextStatus })
    .eq("id", assetId);
  if (updateErr) throw updateErr;
}

export function dedupeLatestPriceSnapshots(
  rows: Array<{
    source: string;
    denomination_g: number | null;
    sell_price_idr: number | null;
    buyback_price_idr: number;
    price_date: string;
    fetched_at: string;
  }>,
): PriceSnapshotRow[] {
  const latestByKey = new Map<string, PriceSnapshotRow>();
  for (const row of rows) {
    const denom = row.denomination_g === null ? null : Number(row.denomination_g);
    const key = `${row.source}:${denom ?? "g"}`;
    if (latestByKey.has(key)) continue;
    latestByKey.set(key, {
      source: row.source as PriceSource,
      denominationG: denom,
      sellPriceIdr:
        row.sell_price_idr === null ? null : Number(row.sell_price_idr),
      buybackPriceIdr: Number(row.buyback_price_idr),
      priceDate: row.price_date,
      fetchedAt: row.fetched_at,
    });
  }
  return Array.from(latestByKey.values());
}

export async function fetchLatestPriceSnapshots(): Promise<PriceSnapshotRow[]> {
  const client = requireClient();
  const { data, error } = await client
    .from("gold_price_snapshots")
    .select("*")
    .order("price_date", { ascending: false })
    .order("fetched_at", { ascending: false })
    .limit(200);
  if (error) throw error;

  return dedupeLatestPriceSnapshots(data ?? []);
}
