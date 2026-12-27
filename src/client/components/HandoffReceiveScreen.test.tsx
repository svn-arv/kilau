// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ValuationSettings } from "../../shared/portfolio";
import type { HandoffAssetPayload } from "../lib/shareGold";
import { HandoffReceiveScreen } from "./HandoffReceiveScreen";

afterEach(() => {
  cleanup();
});

const SETTINGS: ValuationSettings = {
  defaultJewelryCutPct: 10,
  defaultJewelryCutIdr: null,
  defaultNoReceiptCutPct: 20,
  defaultNoReceiptCutIdr: null,
  zakatExcludeDailyWear: true,
  manual24kBuybackIdr: null,
};

const SAMPLE_HANDOFF: HandoffAssetPayload = {
  v: 1,
  kind: "hibah",
  senderName: "Ibu",
  recipientName: "Alya",
  note: "Simpan baik-baik beserta surat aslinya",
  createdDate: "2026-04-05",
  asset: {
    category: "logam_mulia",
    name: "Antam CertiCard 2g",
    brand: "antam",
    series: "CertiCard",
    serialNumber: "SN-998877",
    productionYear: 2024,
    packagingIntact: true,
    jewelryType: null,
    karatLabel: "24K",
    goldColor: null,
    purityPct: 99.99,
    grossWeightG: 2,
    netGoldWeightG: 2,
    hasReceipt: true,
    invoiceNumber: "INV-2024-88",
    sellerName: "Butik Antam",
    acquiredAt: "2024-08-17",
    purchasePriceIdr: 2_850_000,
  },
};

describe("HandoffReceiveScreen", () => {
  it("renders fallback when handoff link is invalid", () => {
    const onOpenVault = vi.fn();
    render(
      <HandoffReceiveScreen
        payload={null}
        snapshots={[]}
        ref24kBuybackIdr={0}
        settings={SETTINGS}
        onImportAsset={vi.fn()}
        onOpenVault={onOpenVault}
      />,
    );

    expect(screen.getByText("Tautan serah terima tidak valid")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Buka Karatku" }));
    expect(onOpenVault).toHaveBeenCalledTimes(1);
  });

  it("renders asset details, live buyback, and imports into vault on 1-tap", async () => {
    const onImportAsset = vi.fn().mockResolvedValue(undefined);
    const onOpenVault = vi.fn();

    render(
      <HandoffReceiveScreen
        payload={SAMPLE_HANDOFF}
        snapshots={[
          {
            priceDate: "2026-04-05",
            fetchedAt: "2026-04-05T02:00:00Z",
            source: "antam",
            denominationG: null,
            sellPriceIdr: 2_050_000,
            buybackPriceIdr: 1_920_000,
          },
        ]}
        ref24kBuybackIdr={1_920_000}
        settings={SETTINGS}
        onImportAsset={onImportAsset}
        onOpenVault={onOpenVault}
      />,
    );

    expect(screen.getByText("Antam CertiCard 2g")).toBeTruthy();
    expect(screen.getByText("SN-998877")).toBeTruthy();
    expect(screen.getByText(/3\.840\.000/)).toBeTruthy();
    expect(screen.getByText(/2\.850\.000/)).toBeTruthy();

    fireEvent.click(
      screen.getByRole("button", { name: /Terima & Catat ke Brankas Saya/i }),
    );

    await waitFor(() => {
      expect(onImportAsset).toHaveBeenCalledWith(SAMPLE_HANDOFF);
      expect(
        screen.getByText("Catatan aset berhasil ditambahkan ke brankas Anda!"),
      ).toBeTruthy();
    });

    fireEvent.click(screen.getByRole("button", { name: "Buka Brankas Saya" }));
    expect(onOpenVault).toHaveBeenCalledTimes(1);
  });
});
