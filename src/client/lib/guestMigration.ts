import {
  createAsset,
  createStorageLocation,
  recordDisposal,
  type PendingDocument,
} from "./api";
import {
  clearGuestVault,
  hasGuestVaultData,
  loadGuestVault,
  loadLocalFileBlob,
} from "./localVault";

export interface MigrationResult {
  migratedAssets: number;
  migratedLocations: number;
  warnings: string[];
}

export async function migrateGuestVaultToCloud(
  userId: string,
): Promise<MigrationResult> {
  if (!hasGuestVaultData()) {
    return { migratedAssets: 0, migratedLocations: 0, warnings: [] };
  }

  const vault = loadGuestVault();
  const warnings: string[] = [];
  const locationIdMap = new Map<string, string>();
  let migratedLocations = 0;

  for (const loc of vault.locations) {
    try {
      const created = await createStorageLocation(userId, loc.name, loc.note);
      locationIdMap.set(loc.id, created.id);
      migratedLocations += 1;
    } catch (err) {
      warnings.push(
        `Lokasi "${loc.name}": ${err instanceof Error ? err.message : "gagal dipindahkan"}`,
      );
    }
  }

  let migratedAssets = 0;
  for (const asset of vault.assets) {
    try {
      const pendingDocuments: PendingDocument[] = [];
      for (const doc of asset.documents) {
        const stored = await loadLocalFileBlob(doc.storage_path);
        if (!stored) continue;
        const file = new File([stored.blob], stored.name, {
          type: stored.type || "image/jpeg",
        });
        pendingDocuments.push({
          id: doc.id,
          docType: doc.doc_type as PendingDocument["docType"],
          file,
        });
      }

      const mappedLocationId = asset.storageLocationId
        ? (locationIdMap.get(asset.storageLocationId) ?? null)
        : null;

      const { assetId, uploadErrors } = await createAsset(userId, {
        category: asset.category,
        name: asset.name,
        status: asset.disposal ? "owned" : asset.status,
        storageLocationId: mappedLocationId,
        acquiredAt: asset.acquiredAt,
        purchasePriceIdr: asset.purchasePriceIdr,
        makingFeeIdr: asset.makingFeeIdr,
        sellerName: asset.sellerName,
        notes: asset.notes,
        brand: asset.details.brand,
        series: asset.details.series,
        serialNumber: asset.details.serialNumber,
        productionYear: asset.details.productionYear,
        packagingIntact: asset.details.packagingIntact,
        jewelryType: asset.details.jewelryType,
        karatLabel: asset.details.karatLabel,
        goldColor: asset.details.goldColor,
        invoiceNumber: asset.details.invoiceNumber,
        purityPct: asset.details.purityPct,
        grossWeightG: asset.details.grossWeightG,
        netGoldWeightG: asset.details.netGoldWeightG,
        hasReceipt: asset.details.hasReceipt,
        buybackBasis: asset.details.buybackBasis,
        shopBuybackCutPct: asset.details.shopBuybackCutPct,
        shopBuybackCutIdr: asset.details.shopBuybackCutIdr,
        isDailyWear: asset.details.isDailyWear,
        pendingDocuments,
      });

      if (uploadErrors.length > 0) {
        warnings.push(...uploadErrors);
      }

      if (asset.disposal) {
        await recordDisposal(assetId, {
          disposedAt: asset.disposal.disposedAt,
          disposalType: asset.disposal.disposalType,
          salePriceIdr: asset.disposal.salePriceIdr,
          buyerName: asset.disposal.buyerName,
          notes: asset.disposal.notes,
        });
      }

      migratedAssets += 1;
    } catch (err) {
      warnings.push(
        `Aset "${asset.name}": ${err instanceof Error ? err.message : "gagal dipindahkan"}`,
      );
    }
  }

  if (migratedAssets > 0 || migratedLocations > 0) {
    await clearGuestVault();
  }

  return { migratedAssets, migratedLocations, warnings };
}
