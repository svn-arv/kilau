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
  it("opens in Jewelry Box mode by default, selects pieces, applies privacyBlur, and switches into Carousel mode", async () => {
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

    // Default mode is Jewelry Box (Kotak Brankas)
    const boxToggle = screen.getByRole("button", { name: "Kotak Brankas" });
    expect(boxToggle.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByText("2 item di kotak")).toBeTruthy();

    // Fallback jewelry box renders all pieces laid bare
    expect(
      await screen.findByRole("region", { name: "Kotak perhiasan brankas 3D" }),
    ).toBeTruthy();

    // Privacy blur applied to valuation in summary card
    const valNode = screen.getByText(/20\.000\.000/);
    expect(valNode.className).toContain("privacy-blur");

    // Select second piece via horizontal tray listbox
    fireEvent.click(
      screen.getByRole("option", { name: /Cincin Nikah Rose/i }),
    );
    expect(
      screen.getByRole("option", { name: /Cincin Nikah Rose/i }).getAttribute("aria-selected"),
    ).toBe("true");

    // Toggle Top-Down & Lid controls
    const topDownBtn = screen.getByRole("button", { name: /Tampilan dari atas/i });
    fireEvent.click(topDownBtn);
    expect(topDownBtn.getAttribute("aria-pressed")).toBe("true");

    const lidBtn = screen.getByRole("button", { name: /Sembunyikan tutup kotak/i });
    fireEvent.click(lidBtn);
    expect(lidBtn.getAttribute("aria-pressed")).toBe("false");

    // Jump straight to 360° Carousel focused on selected ring
    fireEvent.click(screen.getByRole("button", { name: /Putar 360°/i }));

    const carousel = screen.getByRole("region", { name: "Galeri Brankas 3D" });
    expect(carousel.getAttribute("aria-roledescription")).toBe("carousel");
    expect(screen.getAllByRole("group", { name: /dari 2/i })).toHaveLength(2);
    expect(screen.getByText("2 / 2")).toBeTruthy();

    const dot1 = screen.getByRole("button", { name: /Buka aset 1: Antam 10g CertiCard/i });
    const dot2 = screen.getByRole("button", { name: /Buka aset 2: Cincin Nikah Rose/i });
    expect(dot2.getAttribute("aria-current")).toBe("true");

    // Next wraps cleanly from last to first (1 / 2)
    fireEvent.click(screen.getByRole("button", { name: "Aset berikutnya" }));
    expect(screen.getByText("1 / 2")).toBeTruthy();
    expect(dot1.getAttribute("aria-current")).toBe("true");

    // Previous wraps cleanly from first to last (2 / 2)
    fireEvent.click(screen.getByRole("button", { name: "Aset sebelumnya" }));
    expect(screen.getByText("2 / 2")).toBeTruthy();

    // View Details calls onSelectAsset with exact ID
    const detailBtns = screen.getAllByRole("button", { name: "Lihat Detail" });
    fireEvent.click(detailBtns[1]);
    expect(onSelectAsset).toHaveBeenCalledWith("ring-2");
  });

  it("renders Jewelry Box and Carousel in English with I18nProvider", async () => {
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

    expect(screen.getByRole("button", { name: "Jewelry Box" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByText("2 pieces in box")).toBeTruthy();
    expect(await screen.findByRole("button", { name: /Inspect 360°/i })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Carousel" }));
    expect(screen.getByRole("region", { name: "3D Vault Showcase" })).toBeTruthy();
    expect(screen.getByText("2 / 2")).toBeTruthy();
    expect(screen.getByText("Ring · 18K · Rose Gold")).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "View Details" })).toHaveLength(2);
  });
});
