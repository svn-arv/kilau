// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ValuationSettings } from "../../shared/portfolio";
import type { FullAsset, PriceSnapshotRow } from "../lib/api";
import { I18nProvider } from "../lib/i18n";
import { LiquidationModal } from "./LiquidationModal";

afterEach(() => {
  cleanup();
});

const SETTINGS: ValuationSettings = {
  defaultJewelryCutPct: 15,
  defaultNoReceiptCutPct: 25,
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
    id: "bar-5g",
    category: "logam_mulia",
    name: "Antam CertiCard 5g",
    status: "owned",
    storageLocationId: null,
    acquiredAt: "2025-01-01",
    purchasePriceIdr: 8_500_000,
    makingFeeIdr: 0,
    sellerName: null,
    notes: null,
    createdAt: "2025-01-01T00:00:00Z",
    updatedAt: "2025-01-01T00:00:00Z",
    details: {
      brand: "antam",
      series: null,
      serialNumber: null,
      productionYear: 2025,
      packagingIntact: true,
      jewelryType: null,
      karatLabel: "24K",
      goldColor: null,
      invoiceNumber: null,
      purityPct: 99.99,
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
  {
    id: "ring-18k",
    category: "perhiasan",
    name: "Cincin 18K No Receipt",
    status: "owned",
    storageLocationId: null,
    acquiredAt: "2025-02-01",
    purchasePriceIdr: 10_000_000,
    makingFeeIdr: 0,
    sellerName: null,
    notes: null,
    createdAt: "2025-02-01T00:00:00Z",
    updatedAt: "2025-02-01T00:00:00Z",
    details: {
      brand: null,
      series: null,
      serialNumber: null,
      productionYear: null,
      packagingIntact: true,
      jewelryType: "cincin",
      karatLabel: "18K",
      goldColor: "kuning",
      invoiceNumber: null,
      purityPct: 75,
      grossWeightG: 6,
      netGoldWeightG: 6,
      hasReceipt: false,
      buybackBasis: "market",
      shopBuybackCutPct: null,
      shopBuybackCutIdr: null,
      isDailyWear: false,
    },
    documents: [],
    disposal: null,
  },
];

describe("LiquidationModal", () => {
  it("shows savings nudge & unlock button for Free users and triggers paywall", () => {
    const onOpenProPaywall = vi.fn();
    const onClose = vi.fn();

    render(
      <LiquidationModal
        assets={ASSETS}
        snapshots={SNAPSHOTS}
        ref24kBuybackIdr={2_000_000}
        settings={SETTINGS}
        isPro={false}
        privacyBlur=""
        onClose={onClose}
        onOpenProPaywall={onOpenProPaywall}
      />,
    );

    expect(screen.getByText(/Hemat potongan hingga/i)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Buka dengan Karatku Pro/i }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onOpenProPaywall).toHaveBeenCalledTimes(1);
  });

  it("renders full itemized sell plan in English for Pro users", () => {
    render(
      <I18nProvider initialLocale="en">
        <LiquidationModal
          assets={ASSETS}
          snapshots={SNAPSHOTS}
          ref24kBuybackIdr={2_000_000}
          settings={SETTINGS}
          isPro={true}
          privacyBlur=""
          onClose={vi.fn()}
          onOpenProPaywall={vi.fn()}
        />
      </I18nProvider>,
    );

    expect(screen.getByText("Cash-Out Optimizer")).toBeTruthy();
    expect(screen.getByText("Suggested Items to Sell")).toBeTruthy();
    expect(screen.getByText("Antam CertiCard 5g")).toBeTruthy();
  });
});
