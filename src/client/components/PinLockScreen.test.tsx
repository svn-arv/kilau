// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { hashPin } from "../lib/pin";
import { PinLockScreen } from "./PinLockScreen";

afterEach(() => {
  cleanup();
});

describe("PinLockScreen", () => {
  it("shows error on wrong PIN and unlocks on correct PIN", async () => {
    const storedHash = await hashPin("2580", "user-1");
    const onUnlock = vi.fn();
    const onSignOut = vi.fn().mockResolvedValue(undefined);

    render(
      <PinLockScreen
        userId="user-1"
        storedHash={storedHash}
        onUnlock={onUnlock}
        onSignOut={onSignOut}
      />,
    );

    const input = screen.getByLabelText("PIN lokal") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "1111" } });
    fireEvent.click(screen.getByRole("button", { name: "Buka Brankas" }));

    await waitFor(() => {
      expect(screen.getByText("PIN tidak cocok.")).toBeTruthy();
    });
    expect(input.value).toBe("");
    expect(onUnlock).not.toHaveBeenCalled();

    fireEvent.change(input, { target: { value: "2580" } });
    fireEvent.click(screen.getByRole("button", { name: "Buka Brankas" }));

    await waitFor(() => {
      expect(onUnlock).toHaveBeenCalledTimes(1);
    });
  });

  it("triggers onSignOut when user clicks forgot PIN", () => {
    const onSignOut = vi.fn().mockResolvedValue(undefined);
    render(
      <PinLockScreen
        userId="user-1"
        storedHash="abc"
        onUnlock={vi.fn()}
        onSignOut={onSignOut}
      />,
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Lupa PIN? Keluar akun" }),
    );
    expect(onSignOut).toHaveBeenCalledTimes(1);
  });
});
