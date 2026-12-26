// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LegalScreen } from "./LegalScreen";

afterEach(() => {
  cleanup();
});

describe("LegalScreen", () => {
  it("renders Privacy Policy and allows switching to Terms or going back", () => {
    const onBack = vi.fn();
    const onSwitchPage = vi.fn();

    render(
      <LegalScreen
        page="privacy"
        onBack={onBack}
        onSwitchPage={onSwitchPage}
      />,
    );

    expect(screen.getByText("Kebijakan Privasi Karatku")).toBeTruthy();
    expect(screen.getByText(/Penggunaan Data Google Sign-In/i)).toBeTruthy();

    fireEvent.click(
      screen.getByRole("button", { name: "Baca Syarat & Ketentuan" }),
    );
    expect(onSwitchPage).toHaveBeenCalledWith("terms");

    fireEvent.click(screen.getByRole("button", { name: /Kembali/i }));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it("renders Terms of Service and switches back to Privacy Policy", () => {
    const onSwitchPage = vi.fn();

    render(
      <LegalScreen
        page="terms"
        onBack={vi.fn()}
        onSwitchPage={onSwitchPage}
      />,
    );

    expect(screen.getByText("Syarat & Ketentuan Karatku")).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", { name: "Baca Kebijakan Privasi" }),
    );
    expect(onSwitchPage).toHaveBeenCalledWith("privacy");
  });
});
