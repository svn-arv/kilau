// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ValuationSettings } from "../../shared/portfolio";
import type { FullAsset, PriceSnapshotRow, StorageLocation } from "../lib/api";
import { I18nProvider } from "../lib/i18n";
import { Vault3DShowcase } from "./Vault3DShowcase";

afterEach(() => {
  cleanup();
});

const SETTINGS: ValuationSettings = {
  defaultJewelryCutPct: 10,
  defaultNoReceiptCutPct: 20,
  zakatExcludeDailyWear: true,
  manual24kBuybackIdr: null,
};

const LOCATIONS: StorageLocation[] = [
  {
    id: "loc-1",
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
    priceDate: "2026-12-28",
    fetchedAt: "2026-12-28T02:00:00Z",
  },
];

const ASSETS: FullAsset[] = [
  {
    id: "bar-1",
    category: "logam_mulia",
    name: "Antam 10g CertiCard",
    status: "owned",
    storageLocationId: "loc-1",
    acquiredAt: "2025-01-10",
    purchasePriceIdr: 15_000_000,
    makingFeeIdr: 0,
    sellerName: null,
    notes: null,
    createdAt: "2025-01-10T00:00:00Z",
    updatedAt: "2025-01-10T00:00:00Z",
    details: {
      brand: "antam",
      series: null,
      serialNumber: "SN001",
      productionYear: 2025,
      packagingIntact: true,
      jewelryType: null,
      karatLabel: "24K",
      goldColor: null,
      invoiceNumber: null,
      purityPct: 99.99,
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
  {
    id: "ring-2",
    category: "perhiasan",
    name: "Cincin Nikah Rose",
    status: "owned",
    storageLocationId: null,
    acquiredAt: "2024-05-02",
    purchasePriceIdr: 6_000_000,
    makingFeeIdr: 500_000,
    sellerName: null,
    notes: null,
    createdAt: "2024-05-02T00:00:00Z",
    updatedAt: "2024-05-02T00:00:00Z",
    details: {
      brand: null,
      series: null,
      serialNumber: null,
      productionYear: 2024,
      packagingIntact: false,
      jewelryType: "cincin",
      karatLabel: "18K",
      goldColor: "rose",
      invoiceNumber: null,
      purityPct: 75,
      grossWeightG: 4,
      netGoldWeightG: 4,
      hasReceipt: false,
      buybackBasis: "market",
      shopBuybackCutPct: null,
      shopBuybackCutIdr: null,
      isDailyWear: true,
    },
    documents: [],
    disposal: null,
  },
];

describe("Vault3DShowcase", () => {
  it("renders accessible carousel, wraps prev/next, syncs marker dots, privacyBlur, and detail click", () => {
    const onSelectAsset = vi.fn();
    render(
      <Vault3DShowcase
        assets={ASSETS}
        locations={LOCATIONS}
        snapshots={SNAPSHOTS}
        ref24kBuybackIdr={2_000_000}
        valuationSettings={SETTINGS}
        privacyBlur="privacy-blur"
        onSelectAsset={onSelectAsset}
      />,
    );

    const carousel = screen.getByRole("region", { name: "Galeri Brankas 3D" });
    expect(carousel.getAttribute("aria-roledescription")).toBe("carousel");
    expect(screen.getAllByRole("group", { name: /dari 2/i })).toHaveLength(2);
    expect(screen.getByText("1 / 2")).toBeTruthy();

    // Active dot marked with aria-current="true"
    const dot1 = screen.getByRole("button", { name: /Buka aset 1: Antam 10g CertiCard/i });
    const dot2 = screen.getByRole("button", { name: /Buka aset 2: Cincin Nikah Rose/i });
    expect(dot1.getAttribute("aria-current")).toBe("true");
    expect(dot2.getAttribute("aria-current")).toBeNull();

    // Privacy blur applied to valuation
    const valNode = screen.getByText(/20\.000\.000/);
    expect(valNode.className).toContain("privacy-blur");

    // Previous from first wraps cleanly to last (2 / 2)
    fireEvent.click(screen.getByRole("button", { name: "Aset sebelumnya" }));
    expect(screen.getByText("2 / 2")).toBeTruthy();
    expect(dot2.getAttribute("aria-current")).toBe("true");
    expect(screen.getByText("Cincin · 18K · Rose Gold")).toBeTruthy();

    // Next from last wraps cleanly back to first (1 / 2)
    fireEvent.click(screen.getByRole("button", { name: "Aset berikutnya" }));
    expect(screen.getByText("1 / 2")).toBeTruthy();
    expect(dot1.getAttribute("aria-current")).toBe("true");

    // Marker dot click navigates directly to asset 2
    fireEvent.click(dot2);
    expect(screen.getByText("2 / 2")).toBeTruthy();

    // View Details calls onSelectAsset with exact ID
    const detailBtns = screen.getAllByRole("button", { name: "Lihat Detail" });
    fireEvent.click(detailBtns[1]);
    expect(onSelectAsset).toHaveBeenCalledWith("ring-2");
  });

  it("renders in English with I18nProvider", () => {
    render(
      <I18nProvider initialLocale="en">
        <Vault3DShowcase
          assets={ASSETS}
          initialAssetId="ring-2"
          locations={LOCATIONS}
          snapshots={SNAPSHOTS}
          ref24kBuybackIdr={2_000_000}
          valuationSettings={SETTINGS}
          privacyBlur=""
          onSelectAsset={vi.fn()}
        />
      </I18nProvider>,
    );

    expect(screen.getByRole("region", { name: "3D Vault Showcase" })).toBeTruthy();
    expect(screen.getByText("2 / 2")).toBeTruthy();
    expect(screen.getByText("Ring · 18K · Rose Gold")).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "View Details" })).toHaveLength(2);
  });
});
