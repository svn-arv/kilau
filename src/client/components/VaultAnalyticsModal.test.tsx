// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { summarizePortfolio, type ValuationSettings } from "../../shared/portfolio";
import type { FullAsset, PriceSnapshotRow } from "../lib/api";
import { I18nProvider } from "../lib/i18n";
import { VaultAnalyticsModal } from "./VaultAnalyticsModal";

afterEach(() => {
  cleanup();
});

const SETTINGS: ValuationSettings = {
  defaultJewelryCutPct: 10,
  defaultNoReceiptCutPct: 20,
  zakatExcludeDailyWear: true,
  manual24kBuybackIdr: null,
};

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
    name: "Antam 10g",
    status: "owned",
    storageLocationId: null,
    acquiredAt: "2024-06-01",
    purchasePriceIdr: 15_000_000,
    makingFeeIdr: 0,
    sellerName: null,
    notes: null,
    createdAt: "2024-06-01T00:00:00Z",
    updatedAt: "2024-06-01T00:00:00Z",
    details: {
      brand: "antam",
      series: null,
      serialNumber: null,
      productionYear: 2024,
      packagingIntact: true,
      jewelryType: null,
      karatLabel: "24K",
      goldColor: null,
      invoiceNumber: null,
      purityPct: 100,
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

describe("VaultAnalyticsModal", () => {
  const summary = summarizePortfolio({
    assets: ASSETS,
    snapshots: SNAPSHOTS,
    settings: SETTINGS,
    asOfDate: "2026-12-27",
  });

  it("shows free average cost and Pro lock card for Free users", () => {
    const onOpenProPaywall = vi.fn();
    const onClose = vi.fn();

    render(
      <VaultAnalyticsModal
        assets={ASSETS}
        snapshots={SNAPSHOTS}
        summary={summary}
        settings={SETTINGS}
        isPro={false}
        privacyBlur=""
        onClose={onClose}
        onOpenProPaywall={onOpenProPaywall}
      />,
    );

    expect(screen.getByText("Rata-Rata Modal / gram 24K (DCA)")).toBeTruthy();
    expect(screen.getAllByText(/1\.500\.000/).length).toBeGreaterThanOrEqual(1);
    fireEvent.click(screen.getByRole("button", { name: /Buka dengan Karatku Pro/i }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onOpenProPaywall).toHaveBeenCalledTimes(1);
  });

  it("allows Pro users to adjust What-If scenario in English", () => {
    render(
      <I18nProvider initialLocale="en">
        <VaultAnalyticsModal
          assets={ASSETS}
          snapshots={SNAPSHOTS}
          summary={summary}
          settings={SETTINGS}
          isPro={true}
          privacyBlur=""
          onClose={vi.fn()}
          onOpenProPaywall={vi.fn()}
        />
      </I18nProvider>,
    );

    expect(screen.getByText("Analytics & Break-Even")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "+50%" }));
    expect(screen.getByText(/30\.000\.000/)).toBeTruthy();
  });
});
