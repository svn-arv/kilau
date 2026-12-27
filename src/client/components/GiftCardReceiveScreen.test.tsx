// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { GiftCardPayload } from "../lib/shareGold";
import { GiftCardReceiveScreen } from "./GiftCardReceiveScreen";

afterEach(() => {
  cleanup();
});

const SAMPLE_CARD: GiftCardPayload = {
  v: 1,
  kind: "kado",
  occasion: "thr",
  delivery: "fisik",
  brand: "antam",
  grams: 0.5,
  snapshotIdr: 975_000,
  createdDate: "2026-04-01",
  senderName: "Tante Sari",
  recipientName: "Rafi",
  message: "Selamat Lebaran, rajin menabung emas ya!",
};

describe("GiftCardReceiveScreen", () => {
  it("renders fallback state when gift card link is invalid", () => {
    const onOpenVault = vi.fn();
    render(
      <GiftCardReceiveScreen
        card={null}
        snapshots={[]}
        ref24kBuybackIdr={0}
        onSaveToVault={vi.fn()}
        onCreateOwn={vi.fn()}
        onOpenVault={onOpenVault}
      />,
    );

    expect(screen.getByText("Kartu kado tidak valid")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Buka Karatku" }));
    expect(onOpenVault).toHaveBeenCalledTimes(1);
  });

  it("displays gift details, live buyback, and saves to vault on 1-tap", async () => {
    const onSaveToVault = vi.fn().mockResolvedValue(undefined);
    const onCreateOwn = vi.fn();
    const onOpenVault = vi.fn();

    render(
      <GiftCardReceiveScreen
        card={SAMPLE_CARD}
        snapshots={[
          {
            priceDate: "2026-04-02",
            fetchedAt: "2026-04-02T02:00:00Z",
            source: "antam",
            denominationG: null,
            sellPriceIdr: 2_100_000,
            buybackPriceIdr: 1_960_000,
          },
        ]}
        ref24kBuybackIdr={1_960_000}
        onSaveToVault={onSaveToVault}
        onCreateOwn={onCreateOwn}
        onOpenVault={onOpenVault}
      />,
    );

    expect(screen.getByText("THR Emas")).toBeTruthy();
    expect(screen.getByText("Rafi")).toBeTruthy();
    expect(screen.getByText("Tante Sari")).toBeTruthy();
    expect(screen.getByText(/975\.000/)).toBeTruthy();
    expect(screen.getByText(/980\.000/)).toBeTruthy();

    fireEvent.click(
      screen.getByRole("button", { name: /Simpan ke Brankas Karatku/i }),
    );

    await waitFor(() => {
      expect(onSaveToVault).toHaveBeenCalledWith(SAMPLE_CARD);
      expect(
        screen.getByText("Tercatat di brankas Karatku Anda!"),
      ).toBeTruthy();
    });

    fireEvent.click(screen.getByRole("button", { name: "Lihat di Brankas" }));
    expect(onOpenVault).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: /Buat Kartu Sendiri/i }));
    expect(onCreateOwn).toHaveBeenCalledTimes(1);
  });
});
