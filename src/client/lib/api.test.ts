import { describe, expect, it } from "vitest";
import {
  dedupeLatestPriceSnapshots,
  extractFileExtension,
  mapAssetRow,
} from "./api";

describe("extractFileExtension", () => {
  it("extracts normalized extension from normal filenames", () => {
    expect(extractFileExtension("nota-emas.PNG")).toBe("png");
    expect(extractFileExtension("sertifikat.antam.pdf")).toBe("pdf");
    expect(extractFileExtension("photo.jpeg")).toBe("jpeg");
  });

  it("falls back to mimeType or jpg when filename has no dot", () => {
    expect(extractFileExtension("receipt")).toBe("jpg");
    expect(extractFileExtension("receipt", "application/pdf")).toBe("pdf");
    expect(extractFileExtension("scan", "image/png")).toBe("png");
    expect(extractFileExtension("photo", "image/webp")).toBe("webp");
    expect(extractFileExtension(".hidden")).toBe("jpg");
  });
});

describe("dedupeLatestPriceSnapshots", () => {
  it("keeps the first (newest) row per source and denomination", () => {
    const rows = [
      {
        source: "antam",
        denomination_g: 1,
        sell_price_idr: 2_500_000,
        buyback_price_idr: 2_250_000,
        price_date: "2026-12-26",
        fetched_at: "2026-12-26T02:00:00Z",
      },
      {
        source: "antam",
        denomination_g: 1,
        sell_price_idr: 2_400_000,
        buyback_price_idr: 2_150_000,
        price_date: "2026-12-25",
        fetched_at: "2026-12-25T02:00:00Z",
      },
      {
        source: "spot_xau_idr",
        denomination_g: null,
        sell_price_idr: 2_200_000,
        buyback_price_idr: 2_068_000,
        price_date: "2026-12-26",
        fetched_at: "2026-12-26T02:00:00Z",
      },
    ];

    const deduped = dedupeLatestPriceSnapshots(rows);
    expect(deduped).toHaveLength(2);
    expect(deduped[0]).toMatchObject({
      source: "antam",
      denominationG: 1,
      buybackPriceIdr: 2_250_000,
      priceDate: "2026-12-26",
    });
    expect(deduped[1]).toMatchObject({
      source: "spot_xau_idr",
      denominationG: null,
      buybackPriceIdr: 2_068_000,
    });
  });
});

describe("mapAssetRow", () => {
  it("returns null when gold_details is missing", () => {
    const result = mapAssetRow({
      id: "a1",
      user_id: "u1",
      category: "logam_mulia",
      name: "Antam 5g",
      status: "owned",
      storage_location_id: null,
      acquired_at: "2026-01-01",
      purchase_price_idr: 10_000_000,
      making_fee_idr: 0,
      seller_name: null,
      notes: null,
      created_at: "2026-01-01T00:00:00Z",
      updated_at: "2026-01-01T00:00:00Z",
      gold_details: null,
      asset_documents: [],
      asset_disposals: [],
    });
    expect(result).toBeNull();
  });

  it("picks latest disposal without mutating the input array", () => {
    const disposals = [
      {
        id: "d1",
        asset_id: "a1",
        disposed_at: "2026-05-01",
        disposal_type: "sold",
        sale_price_idr: 9_000_000,
        buyer_name: "Toko Lama",
        notes: null,
      },
      {
        id: "d2",
        asset_id: "a1",
        disposed_at: "2026-10-15",
        disposal_type: "sold",
        sale_price_idr: 11_500_000,
        buyer_name: "Butik Antam",
        notes: "Lunas",
      },
    ];

    const mapped = mapAssetRow({
      id: "a1",
      user_id: "u1",
      category: "logam_mulia",
      name: "Antam 5g",
      status: "sold",
      storage_location_id: null,
      acquired_at: "2025-01-01",
      purchase_price_idr: 8_000_000,
      making_fee_idr: 0,
      seller_name: "Butik Antam",
      notes: null,
      created_at: "2025-01-01T00:00:00Z",
      updated_at: "2026-10-15T00:00:00Z",
      gold_details: {
        asset_id: "a1",
        brand: "antam",
        series: "CertiCard",
        serial_number: "SN123",
        production_year: 2025,
        packaging_intact: true,
        jewelry_type: null,
        karat_label: "24K",
        gold_color: null,
        invoice_number: null,
        purity_pct: 99.9,
        gross_weight_g: 5,
        net_gold_weight_g: 5,
        has_receipt: true,
        buyback_basis: "market",
        shop_buyback_cut_pct: null,
        shop_buyback_cut_idr: null,
        is_daily_wear: false,
      },
      asset_documents: [],
      asset_disposals: disposals,
    });

    expect(mapped?.disposal?.id).toBe("d2");
    expect(mapped?.disposal?.salePriceIdr).toBe(11_500_000);
    // Original array order was not mutated
    expect(disposals[0]?.id).toBe("d1");
  });
});
