// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";
import {
  clearGuestVault,
  createGuestAsset,
  createGuestLocation,
  deleteGuestAsset,
  deleteGuestLocation,
  GUEST_USER_ID,
  hasGuestVaultData,
  isLocalStoragePath,
  loadGuestVault,
  recordGuestDisposal,
  updateGuestAsset,
  updateGuestProfile,
} from "./localVault";

afterEach(async () => {
  await clearGuestVault();
});

describe("localVault (Guest mode)", () => {
  it("starts with an empty vault and default Indonesian settings", () => {
    const vault = loadGuestVault();
    expect(vault.profile.id).toBe(GUEST_USER_ID);
    expect(vault.profile.default_jewelry_cut_pct).toBe(10);
    expect(vault.profile.default_no_receipt_cut_pct).toBe(20);
    expect(vault.assets).toEqual([]);
    expect(vault.locations).toEqual([]);
    expect(hasGuestVaultData()).toBe(false);
  });

  it("persists profile updates, locations, assets, edits, and disposals locally", async () => {
    const updated = updateGuestProfile({
      privacy_mode_default: true,
      manual_24k_buyback_idr: 2_200_000,
    });
    expect(updated.privacy_mode_default).toBe(true);
    expect(updated.manual_24k_buyback_idr).toBe(2_200_000);

    const loc = createGuestLocation("Brankas Utama", "Kamar utama");
    expect(hasGuestVaultData()).toBe(true);

    const { assetId } = await createGuestAsset({
      category: "perhiasan",
      name: "Gelang Cartier 17K",
      status: "owned",
      storageLocationId: loc.id,
      acquiredAt: "2026-12-26",
      purchasePriceIdr: 24_000_000,
      makingFeeIdr: 0,
      sellerName: "Toko Emas",
      notes: null,
      brand: null,
      series: null,
      serialNumber: null,
      productionYear: null,
      packagingIntact: true,
      jewelryType: "gelang",
      karatLabel: "17K",
      goldColor: "kuning",
      invoiceNumber: "INV-1",
      purityPct: 70,
      grossWeightG: 12.31,
      netGoldWeightG: 12.31,
      hasReceipt: true,
      buybackBasis: "market",
      shopBuybackCutPct: 10,
      shopBuybackCutIdr: null,
      isDailyWear: false,
    });

    await updateGuestAsset(assetId, {
      category: "perhiasan",
      name: "Gelang Cartier 17K (Updated)",
      status: "owned",
      storageLocationId: loc.id,
      acquiredAt: "2026-12-26",
      purchasePriceIdr: 24_000_000,
      makingFeeIdr: 500_000,
      sellerName: "Toko Emas",
      notes: "Dengan surat",
      brand: null,
      series: null,
      serialNumber: null,
      productionYear: null,
      packagingIntact: true,
      jewelryType: "gelang",
      karatLabel: "17K",
      goldColor: "kuning",
      invoiceNumber: "INV-1",
      purityPct: 70,
      grossWeightG: 12.31,
      netGoldWeightG: 12.31,
      hasReceipt: true,
      buybackBasis: "market",
      shopBuybackCutPct: 10,
      shopBuybackCutIdr: null,
      isDailyWear: false,
    });

    deleteGuestLocation(loc.id);
    const afterLocDel = loadGuestVault();
    expect(afterLocDel.locations).toHaveLength(0);
    expect(afterLocDel.assets[0]?.storageLocationId).toBeNull();
    expect(afterLocDel.assets[0]?.name).toBe("Gelang Cartier 17K (Updated)");

    recordGuestDisposal(assetId, {
      disposedAt: "2026-12-26",
      disposalType: "sold",
      salePriceIdr: 26_000_000,
      buyerName: "Toko Emas",
      notes: "Tunai",
    });

    const afterDispose = loadGuestVault();
    expect(afterDispose.assets[0]?.status).toBe("sold");
    expect(afterDispose.assets[0]?.disposal?.salePriceIdr).toBe(26_000_000);

    await deleteGuestAsset(afterDispose.assets[0]!);
    expect(loadGuestVault().assets).toHaveLength(0);
    expect(isLocalStoragePath("local/abc/receipt-1.jpg")).toBe(true);
    expect(isLocalStoragePath("user-1/abc/receipt-1.jpg")).toBe(false);
  });
});
