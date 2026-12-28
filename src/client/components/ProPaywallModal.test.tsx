// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { resolveEntitlement } from "../../shared/entitlements";
import { I18nProvider } from "../lib/i18n";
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

  it("shows gold-gram ROI context, comparison matrix, and English copy under EN locale", () => {
    render(
      <I18nProvider initialLocale="en">
        <ProPaywallModal
          isGuest={true}
          entitlement={resolveEntitlement(null, new Date(), "en")}
          vaultValueIdr={50_000_000}
          ref24kBuybackIdr={2_000_000}
          activeAssetCount={7}
          onClose={vi.fn()}
          onStartTrialSignIn={vi.fn()}
          onStartCheckout={vi.fn()}
        />
      </I18nProvider>,
    );

    expect(screen.getByText(/Protect your Rp\s*50\.000\.000 vault/i)).toBeTruthy();
    expect(screen.getByText(/0\.07 g gold\/yr/i)).toBeTruthy();
    expect(screen.getByText(/0\.3% of vault \(7 items\)/i)).toBeTruthy();
    expect(screen.getByText("Cash-Out Optimizer (What to Sell)")).toBeTruthy();
    expect(screen.getByText("Comparison")).toBeTruthy();
    expect(screen.getByText("Founding Pro (One-Time)")).toBeTruthy();
  });
});
