import { describe, expect, it } from "vitest";
import {
  calculateSpotIdrSnapshot,
  fetchDailyPriceSnapshots,
  parseGaleri24Html,
  parseIdrAmount,
} from "./prices";

const SAMPLE_HTML = `
<div id="GALERI 24">
  <div>Diperbarui Rabu, 23 Desember 2026</div>
  <div>Harga GALERI 24</div>
  <div><div><div>Berat</div><div>Harga Jual</div><div>Harga Buyback</div></div>
  <div><div class="p-3">0.5</div><div class="p-3">Rp1.213.000</div><div class="p-3">Rp1.088.000</div></div>
  <div><div class="p-3">1</div><div class="p-3">Rp2.314.000</div><div class="p-3">Rp2.180.000</div></div>
  </div>
</div>
<div id="ANTAM">
  <div>Diperbarui Rabu, 23 Desember 2026</div>
  <div>Harga ANTAM</div>
  <div><div><div>Berat</div><div>Harga Jual</div><div>Harga Buyback</div></div>
  <div><div class="p-3">1</div><div class="p-3">Rp2.467.000</div><div class="p-3">Rp2.156.000</div></div>
  <div><div class="p-3">5</div><div class="p-3">Rp12.110.000</div><div class="p-3">Rp10.780.000</div></div>
  </div>
</div>
<div id="UBS">
  <div>Diperbarui Rabu, 23 Desember 2026</div>
  <div>Harga UBS</div>
  <div><div><div>Berat</div><div>Harga Jual</div><div>Harga Buyback</div></div>
  <div><div class="p-3">0.5</div><div class="p-3">Rp1.262.000</div><div class="p-3">Rp1.078.000</div></div>
  <div><div class="p-3">1</div><div class="p-3">Rp2.336.000</div><div class="p-3">Rp2.156.000</div></div>
  </div>
</div>
<div id="ANTAM BATIK">
  <div><div class="p-3">1</div><div class="p-3">Rp3.000.000</div><div class="p-3">Rp2.156.000</div></div>
</div>
`;

describe("parseIdrAmount", () => {
  it("parses Indonesian Rupiah formatted strings", () => {
    expect(parseIdrAmount("Rp2.467.000")).toBe(2_467_000);
    expect(parseIdrAmount("Rp 1.088.000")).toBe(1_088_000);
    expect(parseIdrAmount("-")).toBeNull();
  });
});

describe("parseGaleri24Html", () => {
  it("extracts sell and buyback prices for galeri24, antam, and ubs", () => {
    const rows = parseGaleri24Html(SAMPLE_HTML, "2026-12-23");

    expect(rows).toEqual([
      {
        price_date: "2026-12-23",
        source: "galeri24",
        denomination_g: 0.5,
        sell_price_idr: 1_213_000,
        buyback_price_idr: 1_088_000,
      },
      {
        price_date: "2026-12-23",
        source: "galeri24",
        denomination_g: 1,
        sell_price_idr: 2_314_000,
        buyback_price_idr: 2_180_000,
      },
      {
        price_date: "2026-12-23",
        source: "antam",
        denomination_g: 1,
        sell_price_idr: 2_467_000,
        buyback_price_idr: 2_156_000,
      },
      {
        price_date: "2026-12-23",
        source: "antam",
        denomination_g: 5,
        sell_price_idr: 12_110_000,
        buyback_price_idr: 10_780_000,
      },
      {
        price_date: "2026-12-23",
        source: "ubs",
        denomination_g: 0.5,
        sell_price_idr: 1_262_000,
        buyback_price_idr: 1_078_000,
      },
      {
        price_date: "2026-12-23",
        source: "ubs",
        denomination_g: 1,
        sell_price_idr: 2_336_000,
        buyback_price_idr: 2_156_000,
      },
    ]);
  });

  it("returns empty array when sections are missing", () => {
    expect(parseGaleri24Html("<html></html>", "2026-12-23")).toEqual([]);
  });
});

describe("calculateSpotIdrSnapshot", () => {
  it("converts XAU/USD per troy oz and USD/IDR to IDR per gram with spread", () => {
    const snap = calculateSpotIdrSnapshot({
      xauUsd: 3110.34768,
      usdIdr: 18000,
      priceDate: "2026-12-23",
      buybackSpreadPct: 5,
    });

    expect(snap.source).toBe("spot_xau_idr");
    expect(snap.denomination_g).toBeNull();
    expect(snap.sell_price_idr).toBe(1_800_000);
    expect(snap.buyback_price_idr).toBe(1_710_000);
  });
});

describe("fetchDailyPriceSnapshots", () => {
  it("falls back to spot_xau_idr when Galeri 24 fails", async () => {
    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes("galeri24.co.id")) {
        return new Response("error", { status: 503 });
      }
      if (url.includes("gold-api.com")) {
        return Response.json({ price: 3110.34768 });
      }
      if (url.includes("open.er-api.com")) {
        return Response.json({ rates: { IDR: 18000 } });
      }
      return new Response("not found", { status: 404 });
    };

    const result = await fetchDailyPriceSnapshots("2026-12-23", mockFetch);
    expect(result.sources).toEqual(["spot_xau_idr"]);
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0]?.source).toBe("spot_xau_idr");
    expect(result.errors).toHaveLength(1);
  });
});

describe("getWibDateIso & replaceDailySnapshotsInSupabase", () => {
  it("converts UTC timestamp to WIB (UTC+7) calendar date", async () => {
    const { getWibDateIso } = await import("./prices");
    // 2026-12-25 18:30 UTC is 2026-12-26 01:30 WIB
    expect(getWibDateIso(new Date("2026-12-25T18:30:00Z"))).toBe("2026-12-26");
    // 2026-12-25 16:59 UTC is 2026-12-25 23:59 WIB
    expect(getWibDateIso(new Date("2026-12-25T16:59:00Z"))).toBe("2026-12-25");
  });

  it("deletes existing same-day rows and inserts fresh snapshots", async () => {
    const { replaceDailySnapshotsInSupabase } = await import("./prices");
    const calls: Array<{ method: string; url: string }> = [];
    const mockFetch: typeof fetch = async (input, init) => {
      calls.push({ method: init?.method ?? "GET", url: String(input) });
      return new Response(null, { status: 201 });
    };

    await replaceDailySnapshotsInSupabase({
      supabaseUrl: "https://example.supabase.co",
      supabaseSecretKey: "secret",
      priceDate: "2026-12-26",
      sources: ["antam"],
      rows: [
        {
          price_date: "2026-12-26",
          source: "antam",
          denomination_g: 1,
          sell_price_idr: 2_500_000,
          buyback_price_idr: 2_250_000,
        },
      ],
      fetchFn: mockFetch,
    });

    expect(calls).toHaveLength(2);
    expect(calls[0]?.method).toBe("DELETE");
    expect(calls[0]?.url).toContain("price_date=eq.2026-12-26");
    expect(calls[1]?.method).toBe("POST");
    expect(calls[1]?.url).toContain("/rest/v1/gold_price_snapshots");
  });
});
