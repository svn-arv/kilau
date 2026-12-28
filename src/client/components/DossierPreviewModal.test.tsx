// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { summarizePortfolio, type ValuationSettings } from "../../shared/portfolio";
import type { FullAsset, PriceSnapshotRow, StorageLocation } from "../lib/api";
import { I18nProvider } from "../lib/i18n";
import { DossierPreviewModal } from "./DossierPreviewModal";

afterEach(() => {
  cleanup();
  window.localStorage.clear();
});

const SETTINGS: ValuationSettings = {
  defaultJewelryCutPct: 10,
  defaultNoReceiptCutPct: 20,
  zakatExcludeDailyWear: true,
  manual24kBuybackIdr: null,
};

const LOCATIONS: StorageLocation[] = [
  {
    id: "loc-sdb",
    user_id: "u1",
    name: "SDB Mandiri",
    note: null,
    created_at: "2026-01-01T00:00:00Z",
  },
];

const SNAPSHOTS: PriceSnapshotRow[] = [
  {
    source: "antam",
    denominationG: null,
    sellPriceIdr: 2_100_000,
    buybackPriceIdr: 2_000_000,
    priceDate: "2026-12-27",
    fetchedAt: "2026-12-27T02:00:00Z",
  },
];

const ASSETS: FullAsset[] = [
  {
    id: "bar-1",
    category: "logam_mulia",
    name: "Antam 5g Heirloom",
    status: "owned",
    storageLocationId: "loc-sdb",
    acquiredAt: "2024-06-01",
    purchasePriceIdr: 8_000_000,
    makingFeeIdr: 0,
    sellerName: null,
    notes: null,
    createdAt: "2024-06-01T00:00:00Z",
    updatedAt: "2024-06-01T00:00:00Z",
    details: {
      brand: "antam",
      series: null,
      serialNumber: "SN-123",
      productionYear: 2024,
      packagingIntact: true,
      jewelryType: null,
      karatLabel: "24K",
      goldColor: null,
      invoiceNumber: null,
      purityPct: 100,
      grossWeightG: 5,
      netGoldWeightG: 5,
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

describe("DossierPreviewModal", () => {
  const summary = summarizePortfolio({
    assets: ASSETS,
    snapshots: SNAPSHOTS,
    settings: SETTINGS,
    asOfDate: "2026-12-27",
  });

  it("renders preview, saves heir note, and prints for Pro users", () => {
    const onPrintDossier = vi.fn();

    render(
      <DossierPreviewModal
        ownerLabel="budi@example.com"
        assets={ASSETS}
        locations={LOCATIONS}
        snapshots={SNAPSHOTS}
        summary={summary}
        settings={SETTINGS}
        zakatEnabled={true}
        isPro={true}
        privacyBlur=""
        onClose={vi.fn()}
        onPrintDossier={onPrintDossier}
        onOpenProPaywall={vi.fn()}
      />,
    );

    expect(screen.getByText("Antam 5g Heirloom")).toBeTruthy();
    expect(screen.getByText(/SDB Mandiri/)).toBeTruthy();

    fireEvent.change(screen.getByLabelText(/Catatan untuk Keluarga/i), {
      target: { value: "Kunci SDB di laci kerja" },
    });
    expect(screen.getAllByText("Kunci SDB di laci kerja").length).toBeGreaterThanOrEqual(2);
    expect(window.localStorage.getItem("karatku:dossier-note:v1")).toBe(
      "Kunci SDB di laci kerja",
    );

    fireEvent.click(screen.getByRole("button", { name: /Cetak \/ Simpan PDF/i }));
    expect(onPrintDossier).toHaveBeenCalledWith("Kunci SDB di laci kerja");
  });

  it("renders in English and opens paywall for Free users", () => {
    const onOpenProPaywall = vi.fn();
    const onClose = vi.fn();

    render(
      <I18nProvider initialLocale="en">
        <DossierPreviewModal
          ownerLabel="budi@example.com"
          assets={ASSETS}
          locations={LOCATIONS}
          snapshots={SNAPSHOTS}
          summary={summary}
          settings={SETTINGS}
          zakatEnabled={true}
          isPro={false}
          privacyBlur=""
          onClose={onClose}
          onPrintDossier={vi.fn()}
          onOpenProPaywall={onOpenProPaywall}
        />
      </I18nProvider>,
    );

    expect(screen.getByText("Vault & Estate PDF Dossier")).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", { name: /Unlock PDF Dossier with Karatku Pro/i }),
    );
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onOpenProPaywall).toHaveBeenCalledWith("Vault & Estate PDF Dossier");
  });
});
