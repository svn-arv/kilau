import { describe, expect, it } from "vitest";
import type { FullAsset } from "./api";
import {
  buildHandoffPayloadFromAsset,
  buildWhatsAppShareUrl,
  decodeGiftCardHash,
  decodeHandoffHash,
  encodeGiftCardLink,
  encodeHandoffLink,
  giftCardToAssetFormInput,
  handoffToAssetFormInput,
  type GiftCardPayload,
} from "./shareGold";

const SAMPLE_ASSET: FullAsset = {
  id: "asset-1",
  category: "logam_mulia",
  name: "Antam CertiCard 5g",
  status: "owned",
  storageLocationId: "loc-secret-safe",
  acquiredAt: "2025-05-10",
  purchasePriceIdr: 8_750_000,
  makingFeeIdr: 0,
  sellerName: "Butik Antam Setiabudi",
  notes: "Disimpan di brankas kamar utama",
  details: {
    brand: "antam",
    series: "CertiCard",
    serialNumber: "AA12345678",
    productionYear: 2025,
    packagingIntact: true,
    jewelryType: null,
    karatLabel: "24K",
    goldColor: null,
    invoiceNumber: "INV-2025-001",
    purityPct: 99.99,
    grossWeightG: 5,
    netGoldWeightG: 5,
    hasReceipt: true,
    buybackBasis: "market",
    shopBuybackCutPct: null,
    shopBuybackCutIdr: null,
    isDailyWear: false,
  },
  documents: [
    {
      id: "doc-1",
      asset_id: "asset-1",
      doc_type: "receipt",
      storage_path: "user-1/asset-1/secret-receipt.jpg",
      uploaded_at: "2025-05-10T10:00:00Z",
    },
  ],
  disposal: null,
  createdAt: "2025-05-10T10:00:00Z",
  updatedAt: "2025-05-10T10:00:00Z",
};

describe("shareGold — Gift Card (/kado#...)", () => {
  it("round-trips a gift card payload with Unicode & emoji via hash fragment", () => {
    const payload: GiftCardPayload = {
      v: 1,
      kind: "kado",
      occasion: "thr",
      delivery: "fisik",
      brand: "antam",
      grams: 0.5,
      snapshotIdr: 985_000,
      createdDate: "2026-04-01",
      senderName: "Om Budi",
      recipientName: "Nabila ✨",
      message: "Selamat Idulfitri! Semoga berkah & terus bertumbuh 🌙",
    };

    const url = encodeGiftCardLink("https://karatku.my.id/", payload);
    expect(url.startsWith("https://karatku.my.id/kado#")).toBe(true);
    expect(url).not.toContain("?");

    const hash = url.slice(url.indexOf("#"));
    const decoded = decodeGiftCardHash(hash);
    expect(decoded).toEqual(payload);
  });

  it("rejects malformed, wrong-kind, or invalid-weight gift card hashes", () => {
    expect(decodeGiftCardHash("")).toBeNull();
    expect(decodeGiftCardHash("#not-valid-base64!!!")).toBeNull();

    const wrongKind = btoa(JSON.stringify({ v: 1, kind: "hibah", grams: 1 }));
    expect(decodeGiftCardHash(`#${wrongKind}`)).toBeNull();

    const zeroWeight = btoa(JSON.stringify({ v: 1, kind: "kado", grams: 0 }));
    expect(decodeGiftCardHash(`#${zeroWeight}`)).toBeNull();

    const oversized = `#${"a".repeat(9000)}`;
    expect(decodeGiftCardHash(oversized)).toBeNull();
  });

  it("converts a GiftCardPayload to an AssetFormInput for 1-tap vault saving", () => {
    const input = giftCardToAssetFormInput(
      {
        v: 1,
        kind: "kado",
        occasion: "nikah",
        delivery: "transfer",
        brand: "galeri24",
        grams: 1,
        snapshotIdr: 1_900_000,
        createdDate: "2026-06-15",
        senderName: "Rina",
        recipientName: "Dika",
        message: "Barakallah!",
      },
      "Galeri 24",
    );

    expect(input.category).toBe("logam_mulia");
    expect(input.name).toBe("Galeri 24 1g (Kado Pernikahan)");
    expect(input.brand).toBe("galeri24");
    expect(input.netGoldWeightG).toBe(1);
    expect(input.purchasePriceIdr).toBe(1_900_000);
    expect(input.storageLocationId).toBeNull();
    expect(input.series).toBe("Setara Nilai Emas");
    expect(input.notes).toContain("Rina");
    expect(input.notes).toContain("Barakallah!");
  });
});

describe("shareGold — Asset Handoff (/hibah#...)", () => {
  it("strips private storage location, private notes, and private documents while respecting toggles", () => {
    const payload = buildHandoffPayloadFromAsset({
      asset: SAMPLE_ASSET,
      senderName: "Ayah",
      recipientName: "Kakak",
      note: "Surat asli ada di amplop putih",
      includeSerial: false,
      includePurchasePrice: false,
    });

    const url = encodeHandoffLink("https://karatku.my.id", payload);
    expect(url.startsWith("https://karatku.my.id/hibah#")).toBe(true);

    const decoded = decodeHandoffHash(url.slice(url.indexOf("#")));
    expect(decoded).not.toBeNull();
    expect(decoded?.asset.name).toBe("Antam CertiCard 5g");
    expect(decoded?.asset.serialNumber).toBeNull();
    expect(decoded?.asset.purchasePriceIdr).toBe(0);

    // Ensure private vault fields never leak into serialized JSON
    const rawJson = JSON.stringify(decoded);
    expect(rawJson).not.toContain("loc-secret-safe");
    expect(rawJson).not.toContain("secret-receipt.jpg");
    expect(rawJson).not.toContain("brankas kamar utama");
  });

  it("includes serial number and purchase price when explicitly opted in", () => {
    const payload = buildHandoffPayloadFromAsset({
      asset: SAMPLE_ASSET,
      senderName: "Ayah",
      recipientName: "Kakak",
      note: "",
      includeSerial: true,
      includePurchasePrice: true,
    });

    const url = encodeHandoffLink("https://karatku.my.id", payload);
    const decoded = decodeHandoffHash(url.slice(url.indexOf("#")));
    expect(decoded?.asset.serialNumber).toBe("AA12345678");
    expect(decoded?.asset.purchasePriceIdr).toBe(8_750_000);

    const formInput = handoffToAssetFormInput(decoded!);
    expect(formInput.name).toBe("Antam CertiCard 5g");
    expect(formInput.serialNumber).toBe("AA12345678");
    expect(formInput.purchasePriceIdr).toBe(8_750_000);
    expect(formInput.storageLocationId).toBeNull();
    expect(formInput.notes).toContain("Diterima dari Ayah");
  });

  it("rejects corrupted handoff payloads where net weight exceeds gross weight", () => {
    const bad = btoa(
      JSON.stringify({
        v: 1,
        kind: "hibah",
        senderName: "A",
        recipientName: "B",
        note: "",
        createdDate: "2026-01-01",
        asset: {
          category: "perhiasan",
          name: "Cincin",
          purityPct: 75,
          grossWeightG: 2,
          netGoldWeightG: 5,
        },
      }),
    );
    expect(decodeHandoffHash(`#${bad}`)).toBeNull();
  });

  it("builds a properly URL-encoded WhatsApp share URL", () => {
    const waUrl = buildWhatsAppShareUrl("Halo & terima kasih!\nhttps://karatku.my.id/kado#abc");
    expect(waUrl.startsWith("https://wa.me/?text=")).toBe(true);
    expect(decodeURIComponent(waUrl.replace("https://wa.me/?text=", ""))).toBe(
      "Halo & terima kasih!\nhttps://karatku.my.id/kado#abc",
    );
  });
});
