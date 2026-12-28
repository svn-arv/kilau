import { describe, expect, it } from "vitest";
import { summarizePortfolio } from "../../shared/portfolio";
import type { FullAsset, PriceSnapshotRow, StorageLocation } from "./api";
import { buildVaultDossierHtml } from "./dossier";

describe("buildVaultDossierHtml", () => {
  it("renders grouped locations, buyback values, zakat summary, and escapes HTML", () => {
    const locations: StorageLocation[] = [
      {
        id: "loc-1",
        user_id: "u1",
        name: "SDB <BCA>",
        note: null,
        created_at: "2026-01-01T00:00:00Z",
      },
    ];
    const snapshots: PriceSnapshotRow[] = [
      {
        source: "antam",
        denominationG: 1,
        sellPriceIdr: 2_479_000,
        buybackPriceIdr: 2_170_000,
        priceDate: "2026-12-26",
        fetchedAt: "2026-12-26T02:00:00Z",
      },
    ];
    const assets: FullAsset[] = [
      {
        id: "a1",
        category: "logam_mulia",
        name: 'Antam 10g <script>alert("xss")</script>',
        status: "owned",
        storageLocationId: "loc-1",
        acquiredAt: "2025-01-01",
        purchasePriceIdr: 18_000_000,
        makingFeeIdr: 0,
        sellerName: "Butik Antam",
        notes: "Sertifikat di amplop coklat",
        createdAt: "2025-01-01T00:00:00Z",
        updatedAt: "2026-12-26T00:00:00Z",
        details: {
          brand: "antam",
          series: "CertiCard",
          serialNumber: "SN-9988",
          productionYear: 2025,
          packagingIntact: true,
          jewelryType: null,
          karatLabel: "24K",
          goldColor: null,
          invoiceNumber: null,
          purityPct: 99.9,
          grossWeightG: 10,
          netGoldWeightG: 10,
          hasReceipt: true,
          buybackBasis: "market",
          shopBuybackCutPct: null,
          shopBuybackCutIdr: null,
          isDailyWear: false,
        },
        documents: [],
        disposal: null,
      },
    ];
    const settings = {
      defaultJewelryCutPct: 10,
      defaultNoReceiptCutPct: 20,
      zakatExcludeDailyWear: true,
      manual24kBuybackIdr: null,
    };
    const summary = summarizePortfolio({
      assets,
      snapshots,
      settings,
      asOfDate: "2026-12-26",
    });

    const html = buildVaultDossierHtml({
      ownerLabel: "budi@example.com",
      assets,
      locations,
      snapshots,
      summary,
      settings,
      zakatEnabled: true,
      generatedDate: "2026-12-26",
    });

    expect(html).toContain("Dossier Brankas &amp; Waris");
    expect(html).toContain("SDB &lt;BCA&gt;");
    expect(html).toContain("SN: SN-9988");
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;");
    expect(html).toContain("Ringkasan Zakat Emas");
  });

  it("renders English headings and escapes familyNote HTML", () => {
    const settings = {
      defaultJewelryCutPct: 10,
      defaultNoReceiptCutPct: 20,
      zakatExcludeDailyWear: true,
      manual24kBuybackIdr: null,
    };
    const summary = summarizePortfolio({
      assets: [],
      snapshots: [],
      settings,
      asOfDate: "2026-12-27",
    });

    const html = buildVaultDossierHtml({
      ownerLabel: "owner@example.com",
      assets: [],
      locations: [],
      snapshots: [],
      summary,
      settings,
      zakatEnabled: true,
      generatedDate: "2026-12-27",
      locale: "en",
      familyNote: "Safe key is in drawer\n<b>Important</b>",
    });

    expect(html).toContain('<html lang="en">');
    expect(html).toContain("Vault &amp; Estate Dossier");
    expect(html).toContain("Note for Family & Heirs");
    expect(html).toContain("Safe key is in drawer<br />&lt;b&gt;Important&lt;/b&gt;");
    expect(html).toContain("Gold Zakat Summary");
  });
});
