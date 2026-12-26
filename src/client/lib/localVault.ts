import type { Database } from "../../shared/database.types";
import type { DisposalType, DocType } from "../../shared/portfolio";
import type {
  AssetDocumentRow,
  AssetFormInput,
  FullAsset,
  StorageLocation,
  UserProfile,
} from "./api";
import { extractFileExtension } from "./api";
import { compressImageIfNeeded } from "./image";

export const GUEST_USER_ID = "guest";
export const LOCAL_STORAGE_PREFIX = "local/";

const VAULT_STORAGE_KEY = "karatku:guest-vault:v1";
const IDB_NAME = "karatku-guest-files";
const IDB_STORE = "documents";
const IDB_VERSION = 1;

export interface GuestVaultState {
  version: 1;
  profile: UserProfile;
  locations: StorageLocation[];
  assets: FullAsset[];
}

export interface StoredLocalFile {
  storagePath: string;
  blob: Blob;
  name: string;
  type: string;
  savedAt: string;
}

export function isLocalStoragePath(path: string): boolean {
  return path.startsWith(LOCAL_STORAGE_PREFIX);
}

export function createDefaultGuestProfile(): UserProfile {
  return {
    id: GUEST_USER_ID,
    email: "",
    preferred_currency: "IDR",
    default_jewelry_cut_pct: 10,
    default_jewelry_cut_idr: null,
    default_no_receipt_cut_pct: 20,
    default_no_receipt_cut_idr: null,
    privacy_mode_default: false,
    zakat_enabled: true,
    zakat_exclude_daily_wear: true,
    manual_24k_buyback_idr: null,
    created_at: new Date().toISOString(),
  };
}

function createEmptyVault(): GuestVaultState {
  return {
    version: 1,
    profile: createDefaultGuestProfile(),
    locations: [],
    assets: [],
  };
}

export function loadGuestVault(): GuestVaultState {
  try {
    const raw = window.localStorage.getItem(VAULT_STORAGE_KEY);
    if (!raw) return createEmptyVault();
    const parsed = JSON.parse(raw) as Partial<GuestVaultState>;
    const defaults = createDefaultGuestProfile();
    return {
      version: 1,
      profile: {
        ...defaults,
        ...(parsed.profile ?? {}),
        id: GUEST_USER_ID,
      },
      locations: Array.isArray(parsed.locations) ? parsed.locations : [],
      assets: Array.isArray(parsed.assets) ? parsed.assets : [],
    };
  } catch {
    return createEmptyVault();
  }
}

export function saveGuestVault(state: GuestVaultState): void {
  try {
    window.localStorage.setItem(VAULT_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota or private-browsing errors
  }
}

export function hasGuestVaultData(): boolean {
  const vault = loadGuestVault();
  return vault.assets.length > 0 || vault.locations.length > 0;
}

function openFileDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB tidak tersedia di browser ini."));
      return;
    }
    const request = indexedDB.open(IDB_NAME, IDB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE, { keyPath: "storagePath" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error("Gagal membuka penyimpanan lokal."));
  });
}

export async function saveLocalFileBlob(record: StoredLocalFile): Promise<void> {
  const db = await openFileDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, "readwrite");
    tx.objectStore(IDB_STORE).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () =>
      reject(tx.error ?? new Error("Gagal menyimpan lampiran lokal."));
  });
  db.close();
}

export async function loadLocalFileBlob(
  storagePath: string,
): Promise<StoredLocalFile | null> {
  try {
    const db = await openFileDb();
    const record = await new Promise<StoredLocalFile | null>(
      (resolve, reject) => {
        const tx = db.transaction(IDB_STORE, "readonly");
        const req = tx.objectStore(IDB_STORE).get(storagePath);
        req.onsuccess = () =>
          resolve((req.result as StoredLocalFile | undefined) ?? null);
        req.onerror = () =>
          reject(req.error ?? new Error("Gagal membaca lampiran lokal."));
      },
    );
    db.close();
    return record;
  } catch {
    return null;
  }
}

export async function deleteLocalFileBlobs(
  storagePaths: string[],
): Promise<void> {
  if (storagePaths.length === 0) return;
  try {
    const db = await openFileDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, "readwrite");
      const store = tx.objectStore(IDB_STORE);
      for (const path of storagePaths) {
        store.delete(path);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore cleanup errors if IndexedDB is unavailable
  }
}

export async function clearAllLocalFileBlobs(): Promise<void> {
  try {
    const db = await openFileDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore cleanup errors
  }
}

export async function getLocalDocumentUrl(
  storagePath: string,
): Promise<string> {
  const record = await loadLocalFileBlob(storagePath);
  if (!record) return "";
  return URL.createObjectURL(record.blob);
}

export function updateGuestProfile(
  patch: Database["public"]["Tables"]["users"]["Update"],
): UserProfile {
  const vault = loadGuestVault();
  const updated: UserProfile = {
    ...vault.profile,
    ...patch,
    id: GUEST_USER_ID,
  };
  saveGuestVault({ ...vault, profile: updated });
  return updated;
}

export function createGuestLocation(
  name: string,
  note: string | null,
): StorageLocation {
  const vault = loadGuestVault();
  const next: StorageLocation = {
    id: crypto.randomUUID(),
    user_id: GUEST_USER_ID,
    name: name.trim(),
    note: note?.trim() || null,
    created_at: new Date().toISOString(),
  };
  const locations = [...vault.locations, next].sort((a, b) =>
    a.name.localeCompare(b.name),
  );
  saveGuestVault({ ...vault, locations });
  return next;
}

export function deleteGuestLocation(id: string): void {
  const vault = loadGuestVault();
  const locations = vault.locations.filter((loc) => loc.id !== id);
  const assets = vault.assets.map((asset) =>
    asset.storageLocationId === id
      ? { ...asset, storageLocationId: null }
      : asset,
  );
  saveGuestVault({ ...vault, locations, assets });
}

export async function uploadGuestAssetDocument(
  assetId: string,
  docType: DocType,
  rawFile: File,
): Promise<AssetDocumentRow> {
  const file = await compressImageIfNeeded(rawFile);
  const ext = extractFileExtension(file.name, file.type);
  const id = crypto.randomUUID();
  const storagePath = `${LOCAL_STORAGE_PREFIX}${assetId}/${docType}-${id}.${ext}`;
  const uploadedAt = new Date().toISOString();

  await saveLocalFileBlob({
    storagePath,
    blob: file,
    name: file.name,
    type: file.type || "image/jpeg",
    savedAt: uploadedAt,
  });

  const docRow: AssetDocumentRow = {
    id,
    asset_id: assetId,
    doc_type: docType,
    storage_path: storagePath,
    uploaded_at: uploadedAt,
  };

  const vault = loadGuestVault();
  const assets = vault.assets.map((asset) =>
    asset.id === assetId
      ? { ...asset, documents: [...asset.documents, docRow] }
      : asset,
  );
  saveGuestVault({ ...vault, assets });
  return docRow;
}

export async function deleteGuestAssetDocument(
  doc: AssetDocumentRow,
): Promise<void> {
  await deleteLocalFileBlobs([doc.storage_path]);
  const vault = loadGuestVault();
  const assets = vault.assets.map((asset) =>
    asset.id === doc.asset_id
      ? {
          ...asset,
          documents: asset.documents.filter((d) => d.id !== doc.id),
        }
      : asset,
  );
  saveGuestVault({ ...vault, assets });
}

function buildFullAssetFromInput(
  id: string,
  input: AssetFormInput,
  existing?: FullAsset,
): FullAsset {
  const now = new Date().toISOString();
  const isLm = input.category === "logam_mulia";
  return {
    id,
    category: input.category,
    name: input.name.trim(),
    status: input.status,
    storageLocationId: input.storageLocationId,
    acquiredAt: input.acquiredAt,
    purchasePriceIdr: input.purchasePriceIdr,
    makingFeeIdr: input.makingFeeIdr,
    sellerName: input.sellerName?.trim() || null,
    notes: input.notes?.trim() || null,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
    details: {
      brand: isLm ? input.brand : null,
      series: isLm ? input.series?.trim() || null : null,
      serialNumber: isLm ? input.serialNumber?.trim() || null : null,
      productionYear: isLm ? input.productionYear : null,
      packagingIntact: isLm ? input.packagingIntact : true,
      jewelryType: isLm ? null : input.jewelryType,
      karatLabel: input.karatLabel,
      goldColor: isLm ? null : input.goldColor,
      invoiceNumber: input.invoiceNumber?.trim() || null,
      purityPct: input.purityPct,
      grossWeightG: input.grossWeightG,
      netGoldWeightG: input.netGoldWeightG,
      hasReceipt: input.hasReceipt,
      buybackBasis: isLm ? "market" : input.buybackBasis,
      shopBuybackCutPct: isLm ? null : input.shopBuybackCutPct,
      shopBuybackCutIdr: isLm ? null : input.shopBuybackCutIdr,
      isDailyWear: isLm ? false : input.isDailyWear,
    },
    documents: existing?.documents ?? [],
    disposal: existing?.disposal ?? null,
  };
}

export async function createGuestAsset(
  input: AssetFormInput,
): Promise<{ assetId: string; uploadErrors: string[] }> {
  const vault = loadGuestVault();
  const assetId = crypto.randomUUID();
  const nextAsset = buildFullAssetFromInput(assetId, input);
  saveGuestVault({ ...vault, assets: [nextAsset, ...vault.assets] });

  const uploadErrors: string[] = [];
  for (const item of input.pendingDocuments ?? []) {
    try {
      await uploadGuestAssetDocument(assetId, item.docType, item.file);
    } catch (err) {
      uploadErrors.push(
        `${item.file.name}: ${err instanceof Error ? err.message : "gagal simpan lokal"}`,
      );
    }
  }

  return { assetId, uploadErrors };
}

export async function updateGuestAsset(
  assetId: string,
  input: AssetFormInput,
): Promise<{ uploadErrors: string[] }> {
  const vault = loadGuestVault();
  const existing = vault.assets.find((a) => a.id === assetId);
  if (!existing) {
    throw new Error("Aset lokal tidak ditemukan.");
  }

  const updated = buildFullAssetFromInput(assetId, input, existing);
  const assets = vault.assets.map((a) => (a.id === assetId ? updated : a));
  saveGuestVault({ ...vault, assets });

  const uploadErrors: string[] = [];
  for (const item of input.pendingDocuments ?? []) {
    try {
      await uploadGuestAssetDocument(assetId, item.docType, item.file);
    } catch (err) {
      uploadErrors.push(
        `${item.file.name}: ${err instanceof Error ? err.message : "gagal simpan lokal"}`,
      );
    }
  }

  return { uploadErrors };
}

export async function deleteGuestAsset(asset: FullAsset): Promise<void> {
  const paths = asset.documents
    .map((doc) => doc.storage_path)
    .filter(isLocalStoragePath);
  await deleteLocalFileBlobs(paths);
  const vault = loadGuestVault();
  saveGuestVault({
    ...vault,
    assets: vault.assets.filter((a) => a.id !== asset.id),
  });
}

export function recordGuestDisposal(
  assetId: string,
  input: {
    disposedAt: string;
    disposalType: DisposalType;
    salePriceIdr: number;
    buyerName: string | null;
    notes: string | null;
  },
): void {
  const vault = loadGuestVault();
  const nextStatus = input.disposalType === "gifted" ? "gifted" : "sold";
  const now = new Date().toISOString();
  const assets = vault.assets.map((asset) => {
    if (asset.id !== assetId) return asset;
    return {
      ...asset,
      status: nextStatus as FullAsset["status"],
      updatedAt: now,
      disposal: {
        id: crypto.randomUUID(),
        disposalType: input.disposalType,
        disposedAt: input.disposedAt,
        salePriceIdr: input.salePriceIdr,
        buyerName: input.buyerName?.trim() || null,
        notes: input.notes?.trim() || null,
      },
    };
  });
  saveGuestVault({ ...vault, assets });
}

export async function clearGuestVault(): Promise<void> {
  await clearAllLocalFileBlobs();
  try {
    window.localStorage.removeItem(VAULT_STORAGE_KEY);
  } catch {
    // Ignore
  }
}
