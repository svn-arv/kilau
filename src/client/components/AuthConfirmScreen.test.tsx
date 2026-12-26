// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const { verifyOtpMock, updateUserMock } = vi.hoisted(() => ({
  verifyOtpMock: vi.fn(),
  updateUserMock: vi.fn(),
}));

vi.mock("../lib/supabase", () => ({
  isSupabaseConfigured: true,
  supabase: {
    auth: {
      verifyOtp: verifyOtpMock,
      updateUser: updateUserMock,
    },
  },
}));

import { AuthConfirmScreen } from "./AuthConfirmScreen";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("AuthConfirmScreen", () => {
  it("verifies signup token_hash on button click and calls onComplete", async () => {
    verifyOtpMock.mockResolvedValueOnce({ error: null });
    const onComplete = vi.fn();
    render(
      <AuthConfirmScreen
        route={{
          active: true,
          status: "ready",
          params: { tokenHash: "hash-abc", type: "signup" },
        }}
        onComplete={onComplete}
        onCancel={vi.fn()}
      />,
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Konfirmasi Email & Masuk" }),
    );

    await waitFor(() => {
      expect(verifyOtpMock).toHaveBeenCalledWith({
        token_hash: "hash-abc",
        type: "signup",
      });
      expect(onComplete).toHaveBeenCalledTimes(1);
    });
  });

  it("renders error state for invalid links and returns via onCancel", () => {
    const onCancel = vi.fn();
    render(
      <AuthConfirmScreen
        route={{
          active: true,
          status: "error",
          message: "Tautan verifikasi tidak lengkap.",
        }}
        onComplete={vi.fn()}
        onCancel={onCancel}
      />,
    );

    expect(screen.getByText("Tautan tidak dapat digunakan")).toBeTruthy();
    expect(screen.getByText("Tautan verifikasi tidak lengkap.")).toBeTruthy();

    fireEvent.click(
      screen.getByRole("button", { name: "Kembali ke Halaman Masuk" }),
    );
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("handles recovery flow, validates mismatched passwords, and saves new password", async () => {
    verifyOtpMock.mockResolvedValueOnce({ error: null });
    updateUserMock.mockResolvedValueOnce({ error: null });
    const onComplete = vi.fn();

    render(
      <AuthConfirmScreen
        route={{
          active: true,
          status: "ready",
          params: { tokenHash: "rec-hash", type: "recovery" },
        }}
        onComplete={onComplete}
        onCancel={vi.fn()}
      />,
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Lanjutkan Atur Password" }),
    );

    await waitFor(() => {
      expect(screen.getByText("Buat password baru")).toBeTruthy();
    });

    fireEvent.change(screen.getByLabelText("Password Baru"), {
      target: { value: "password123" },
    });
    fireEvent.change(screen.getByLabelText("Ulangi Password Baru"), {
      target: { value: "berbeda123" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Simpan Password Baru" }),
    );

    expect(screen.getByText("Konfirmasi password tidak sama.")).toBeTruthy();
    expect(updateUserMock).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("Ulangi Password Baru"), {
      target: { value: "password123" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Simpan Password Baru" }),
    );

    await waitFor(() => {
      expect(updateUserMock).toHaveBeenCalledWith({ password: "password123" });
      expect(screen.getByText("Password diperbarui")).toBeTruthy();
    });

    fireEvent.click(screen.getByRole("button", { name: "Buka Brankas" }));
    expect(onComplete).toHaveBeenCalledTimes(1);
  });
});
