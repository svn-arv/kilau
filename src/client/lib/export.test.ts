import { describe, expect, it } from "vitest";
import type { FullAsset, StorageLocation } from "./api";
import { buildAssetsCsv, buildAssetsJson } from "./export";

const sampleLocations: StorageLocation[] = [
  { id: "loc-1", user_id: "u1", name: "Brankas Utama", note: null, created_at: "2026-01-01T00:00:00Z" },
];

const sampleAssets: FullAsset[] = [
  {
    id: "a1",
    category: "perhiasan",
    name: 'Kalung "Rantai", 18K',
    status: "owned",
    storageLocationId: "loc-1",
    acquiredAt: "2025-02-01",
    purchasePriceIdr: 5_000_000,
    makingFeeIdr: 250_000,
    sellerName: "Toko Emas Maju",
    notes: "Hadiah\nulang tahun",
    createdAt: "2025-02-01T00:00:00Z",
    updatedAt: "2025-02-01T00:00:00Z",
    details: {
      brand: null,
      series: null,
      serialNumber: null,
      productionYear: null,
      packagingIntact: true,
      jewelryType: "kalung",
      karatLabel: "18K",
      goldColor: "rose",
      invoiceNumber: "INV-01",
      purityPct: 75,
      grossWeightG: 5.5,
      netGoldWeightG: 5,
      hasReceipt: true,
      buybackBasis: "market",
      shopBuybackCutPct: 10,
      shopBuybackCutIdr: null,
      isDailyWear: false,
    },
    documents: [],
    disposal: null,
  },
];

describe("export helpers", () => {
  it("escapes commas, quotes, and newlines in CSV output", () => {
    const csv = buildAssetsCsv(sampleAssets, sampleLocations);
    const lines = csv.split("\n");
    expect(lines[0]).toContain("name,category,status");
    expect(csv).toContain('"Kalung ""Rantai"", 18K"');
    expect(csv).toContain("Brankas Utama");
    expect(csv).toContain(",Hadiah ulang tahun,");
  });

  it("neutralizes CSV formula injection prefixes in string cells", () => {
    const dangerous: FullAsset[] = [
      {
        ...sampleAssets[0]!,
        name: "=CMD|' /C calc'!A0",
        notes: "+SUM(A1:A2)",
        sellerName: "@evil",
      },
    ];
    const csv = buildAssetsCsv(dangerous, sampleLocations);
    expect(csv).toContain("'=CMD|' /C calc'!A0");
    expect(csv).toContain("'+SUM(A1:A2)");
    expect(csv).toContain("'@evil");
  });

  it("serializes assets and locations to formatted JSON", () => {
    const parsed = JSON.parse(buildAssetsJson(sampleAssets, sampleLocations)) as {
      assets: FullAsset[];
      locations: StorageLocation[];
      exportedAt: string;
    };
    expect(parsed.assets).toHaveLength(1);
    expect(parsed.locations).toHaveLength(1);
    expect(parsed.exportedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });
});
