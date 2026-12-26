// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { resolveEntitlement } from "../../shared/entitlements";
import { ProPaywallModal } from "./ProPaywallModal";

afterEach(() => {
  cleanup();
});

describe("ProPaywallModal", () => {
  it("shows vault value context and triggers trial sign-in for Guests", () => {
    const onStartTrialSignIn = vi.fn();
    const onClose = vi.fn();

    render(
      <ProPaywallModal
        isGuest={true}
        entitlement={resolveEntitlement(null)}
        vaultValueIdr={48_200_000}
        onClose={onClose}
        onStartTrialSignIn={onStartTrialSignIn}
        onStartCheckout={vi.fn()}
      />,
    );

    expect(screen.getByText(/48\.200\.000/)).toBeTruthy();
    expect(screen.getByText(/gratis tanpa batas item selamanya/i)).toBeTruthy();

    fireEvent.click(
      screen.getByRole("button", { name: "Mulai Uji Coba Cloud 14 Hari Gratis" }),
    );
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onStartTrialSignIn).toHaveBeenCalledTimes(1);
  });

  it("allows signed-in user to select Pro 1 Tahun and trigger checkout", async () => {
    const onStartCheckout = vi.fn().mockResolvedValue({
      code: "billing_not_configured",
      message: "Hubungi halo@karatku.my.id untuk aktivasi.",
    });

    render(
      <ProPaywallModal
        isGuest={false}
        entitlement={resolveEntitlement(null)}
        vaultValueIdr={0}
        onClose={vi.fn()}
        onStartTrialSignIn={vi.fn()}
        onStartCheckout={onStartCheckout}
      />,
    );

    fireEvent.click(screen.getByText("Pro 1 Tahun"));
    fireEvent.click(
      screen.getByRole("button", { name: /Aktifkan via QRIS \/ VA · Rp 149\.000/i }),
    );

    await waitFor(() => {
      expect(onStartCheckout).toHaveBeenCalledWith("pro_yearly");
      expect(
        screen.getByRole("link", { name: /halo@karatku\.my\.id/ }),
      ).toBeTruthy();
    });
  });
});
