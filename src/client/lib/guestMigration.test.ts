// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";

const { createStorageLocationMock, createAssetMock, recordDisposalMock } =
  vi.hoisted(() => ({
    createStorageLocationMock: vi.fn(),
    createAssetMock: vi.fn(),
    recordDisposalMock: vi.fn(),
  }));

vi.mock("./api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./api")>();
  return {
    ...actual,
    createStorageLocation: createStorageLocationMock,
    createAsset: createAssetMock,
    recordDisposal: recordDisposalMock,
  };
});

import { migrateGuestVaultToCloud } from "./guestMigration";
import {
  clearGuestVault,
  createGuestAsset,
  createGuestLocation,
  hasGuestVaultData,
  recordGuestDisposal,
} from "./localVault";

afterEach(async () => {
  await clearGuestVault();
  vi.clearAllMocks();
});

describe("migrateGuestVaultToCloud", () => {
  it("is a no-op when guest vault has no assets or locations", async () => {
    const res = await migrateGuestVaultToCloud("user-uuid");
    expect(res).toEqual({
      migratedAssets: 0,
      migratedLocations: 0,
      warnings: [],
    });
    expect(createAssetMock).not.toHaveBeenCalled();
  });

  it("migrates locations, remaps location IDs, migrates disposals, and clears guest vault", async () => {
    const guestLoc = createGuestLocation("SDB BCA", null);
    const { assetId } = await createGuestAsset({
      category: "logam_mulia",
      name: "Antam 5g",
      status: "owned",
      storageLocationId: guestLoc.id,
      acquiredAt: "2025-06-01",
      purchasePriceIdr: 9_000_000,
      makingFeeIdr: 0,
      sellerName: "Butik Antam",
      notes: null,
      brand: "antam",
      series: "CertiCard / CertiEye",
      serialNumber: "SN-01",
      productionYear: 2025,
      packagingIntact: true,
      jewelryType: null,
      karatLabel: "24K",
      goldColor: null,
      invoiceNumber: null,
      purityPct: 99.9,
      grossWeightG: 5,
      netGoldWeightG: 5,
      hasReceipt: true,
      buybackBasis: "market",
      shopBuybackCutPct: null,
      shopBuybackCutIdr: null,
      isDailyWear: false,
    });

    recordGuestDisposal(assetId, {
      disposedAt: "2026-12-20",
      disposalType: "sold",
      salePriceIdr: 10_800_000,
      buyerName: "Butik Antam",
      notes: null,
    });

    createStorageLocationMock.mockResolvedValueOnce({
      id: "cloud-loc-1",
      user_id: "user-uuid",
      name: "SDB BCA",
      note: null,
      created_at: "2026-12-26T00:00:00Z",
    });
    createAssetMock.mockResolvedValueOnce({
      assetId: "cloud-asset-1",
      uploadErrors: [],
    });
    recordDisposalMock.mockResolvedValueOnce(undefined);

    const res = await migrateGuestVaultToCloud("user-uuid");
    expect(res).toEqual({
      migratedAssets: 1,
      migratedLocations: 1,
      warnings: [],
    });
    expect(createAssetMock).toHaveBeenCalledWith(
      "user-uuid",
      expect.objectContaining({
        name: "Antam 5g",
        storageLocationId: "cloud-loc-1",
      }),
    );
    expect(recordDisposalMock).toHaveBeenCalledWith(
      "cloud-asset-1",
      expect.objectContaining({
        disposalType: "sold",
        salePriceIdr: 10_800_000,
      }),
    );
    expect(hasGuestVaultData()).toBe(false);
  });
});
