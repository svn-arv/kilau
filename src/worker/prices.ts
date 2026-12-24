import type { PriceSource } from "../shared/gold";

export interface PriceSnapshotInsert {
  price_date: string;
  source: PriceSource;
  denomination_g: number | null;
  sell_price_idr: number | null;
  buyback_price_idr: number;
}

export interface FetchDailyPricesResult {
  rows: PriceSnapshotInsert[];
  sources: PriceSource[];
  errors: string[];
}

const GALERI24_URL = "https://galeri24.co.id/harga-emas";
const GOLD_API_URL = "https://api.gold-api.com/price/XAU";
const FX_API_URL = "https://open.er-api.com/v6/latest/USD";
const TROY_OUNCE_IN_GRAMS = 31.1034768;
const DEFAULT_SPOT_BUYBACK_SPREAD_PCT = 6;

const VENDOR_SECTIONS: Array<{ id: string; source: PriceSource }> = [
  { id: "GALERI 24", source: "galeri24" },
  { id: "ANTAM", source: "antam" },
  { id: "UBS", source: "ubs" },
];

export function getWibDateIso(now: Date = new Date()): string {
  const wib = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  return wib.toISOString().slice(0, 10);
}

export function parseIdrAmount(raw: string): number | null {
  const digits = raw.replace(/[^0-9]/g, "");
  if (!digits) return null;
  const value = Number(digits);
  return Number.isFinite(value) && value > 0 ? value : null;
}

function extractVendorSection(html: string, vendorId: string): string | null {
  const marker = `id="${vendorId}"`;
  const start = html.indexOf(marker);
  if (start === -1) return null;

  const afterStart = html.indexOf("id=\"", start + marker.length);
  return afterStart === -1
    ? html.slice(start)
    : html.slice(start, afterStart);
}

export function parseGaleri24Html(
  html: string,
  priceDate: string,
): PriceSnapshotInsert[] {
  const rows: PriceSnapshotInsert[] = [];
  const seen = new Set<string>();
  const rowPattern =
    /<div[^>]*>\s*(\d+(?:[.,]\d+)?)\s*<\/div>\s*<div[^>]*>\s*(Rp[\s0-9.]+)\s*<\/div>\s*<div[^>]*>\s*(Rp[\s0-9.]+)\s*<\/div>/gi;

  for (const vendor of VENDOR_SECTIONS) {
    const section = extractVendorSection(html, vendor.id);
    if (!section) continue;

    rowPattern.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = rowPattern.exec(section)) !== null) {
      const weight = Number(match[1].replace(",", "."));
      const sellIdr = parseIdrAmount(match[2]);
      const buybackIdr = parseIdrAmount(match[3]);
      if (!Number.isFinite(weight) || weight <= 0 || !sellIdr || !buybackIdr) {
        continue;
      }

      const key = `${vendor.source}:${weight}`;
      if (seen.has(key)) continue;
      seen.add(key);

      rows.push({
        price_date: priceDate,
        source: vendor.source,
        denomination_g: weight,
        sell_price_idr: sellIdr,
        buyback_price_idr: buybackIdr,
      });
    }
  }

  return rows;
}

export function calculateSpotIdrSnapshot(input: {
  xauUsd: number;
  usdIdr: number;
  priceDate: string;
  buybackSpreadPct?: number;
}): PriceSnapshotInsert {
  const spread = input.buybackSpreadPct ?? DEFAULT_SPOT_BUYBACK_SPREAD_PCT;
  const perGramIdr = (input.xauUsd / TROY_OUNCE_IN_GRAMS) * input.usdIdr;
  const sellPriceIdr = Math.round(perGramIdr);
  const buybackPriceIdr = Math.round(perGramIdr * (1 - spread / 100));

  return {
    price_date: input.priceDate,
    source: "spot_xau_idr",
    denomination_g: null,
    sell_price_idr: sellPriceIdr,
    buyback_price_idr: buybackPriceIdr,
  };
}

export async function fetchDailyPriceSnapshots(
  priceDate: string,
  fetchFn: typeof fetch = fetch,
): Promise<FetchDailyPricesResult> {
  const rows: PriceSnapshotInsert[] = [];
  const errors: string[] = [];

  try {
    const res = await fetchFn(GALERI24_URL, {
      headers: {
        "User-Agent": "KaratkuPriceSync/1.0 (+https://karatku.my.id)",
      },
    });
    if (!res.ok) {
      errors.push(`galeri24 HTTP ${res.status}`);
    } else {
      const html = await res.text();
      const parsed = parseGaleri24Html(html, priceDate);
      if (parsed.length === 0) {
        errors.push("galeri24 returned 0 parsed rows");
      } else {
        rows.push(...parsed);
      }
    }
  } catch (err) {
    errors.push(
      `galeri24 failed: ${err instanceof Error ? err.message : String(err)}`,
    );
  }

  try {
    const [xauRes, fxRes] = await Promise.all([
      fetchFn(GOLD_API_URL),
      fetchFn(FX_API_URL),
    ]);
    if (!xauRes.ok || !fxRes.ok) {
      errors.push(`spot HTTP ${xauRes.status}/${fxRes.status}`);
    } else {
      const xauJson = (await xauRes.json()) as { price?: number };
      const fxJson = (await fxRes.json()) as { rates?: { IDR?: number } };
      const xauUsd = xauJson.price;
      const usdIdr = fxJson.rates?.IDR;
      if (
        typeof xauUsd === "number" &&
        xauUsd > 0 &&
        typeof usdIdr === "number" &&
        usdIdr > 0
      ) {
        rows.push(
          calculateSpotIdrSnapshot({ xauUsd, usdIdr, priceDate }),
        );
      } else {
        errors.push("spot returned invalid price or FX rate");
      }
    }
  } catch (err) {
    errors.push(
      `spot failed: ${err instanceof Error ? err.message : String(err)}`,
    );
  }

  const sources = Array.from(new Set(rows.map((r) => r.source)));
  return { rows, sources, errors };
}

export async function replaceDailySnapshotsInSupabase(input: {
  supabaseUrl: string;
  supabaseSecretKey: string;
  priceDate: string;
  rows: PriceSnapshotInsert[];
  sources: PriceSource[];
  fetchFn?: typeof fetch;
}): Promise<void> {
  if (input.rows.length === 0 || input.sources.length === 0) return;

  const fetchFn = input.fetchFn ?? fetch;
  const headers = {
    apikey: input.supabaseSecretKey,
    Authorization: `Bearer ${input.supabaseSecretKey}`,
    "Content-Type": "application/json",
  };

  const inList = input.sources.join(",");
  const deleteUrl = `${input.supabaseUrl}/rest/v1/gold_price_snapshots?price_date=eq.${encodeURIComponent(input.priceDate)}&source=in.(${encodeURIComponent(inList)})`;
  const deleteRes = await fetchFn(deleteUrl, { method: "DELETE", headers });
  if (!deleteRes.ok) {
    throw new Error(
      `Supabase delete failed (${deleteRes.status}): ${await deleteRes.text()}`,
    );
  }

  const insertUrl = `${input.supabaseUrl}/rest/v1/gold_price_snapshots`;
  const insertRes = await fetchFn(insertUrl, {
    method: "POST",
    headers: { ...headers, Prefer: "return=minimal" },
    body: JSON.stringify(input.rows),
  });
  if (!insertRes.ok) {
    throw new Error(
      `Supabase insert failed (${insertRes.status}): ${await insertRes.text()}`,
    );
  }
}
