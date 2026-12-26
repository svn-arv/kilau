// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const { signUpMock, signInWithPasswordMock, signInWithOtpMock, resetPasswordMock } =
  vi.hoisted(() => ({
    signUpMock: vi.fn(),
    signInWithPasswordMock: vi.fn(),
    signInWithOtpMock: vi.fn(),
    resetPasswordMock: vi.fn(),
  }));

vi.mock("../lib/supabase", () => ({
  isSupabaseConfigured: true,
  supabase: {
    auth: {
      signUp: signUpMock,
      signInWithPassword: signInWithPasswordMock,
      signInWithOtp: signInWithOtpMock,
      resetPasswordForEmail: resetPasswordMock,
      resend: vi.fn().mockResolvedValue({ error: null }),
    },
  },
}));

import { AuthScreen } from "./AuthScreen";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("AuthScreen", () => {
  it("switches tabs, toggles password visibility, and opens legal links", () => {
    const onOpenLegal = vi.fn();
    render(<AuthScreen onOpenLegal={onOpenLegal} />);

    const passwordInput = screen.getByLabelText("Password") as HTMLInputElement;
    expect(passwordInput.type).toBe("password");

    fireEvent.click(screen.getByLabelText("Tampilkan password"));
    expect(passwordInput.type).toBe("text");

    fireEvent.click(screen.getByRole("tab", { name: "Tautan" }));
    expect(screen.queryByLabelText("Password")).toBeNull();
    expect(screen.getByRole("button", { name: "Kirim Tautan Masuk" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Kebijakan Privasi" }));
    expect(onOpenLegal).toHaveBeenCalledWith("privacy");

    fireEvent.click(screen.getByRole("button", { name: "Syarat & Ketentuan" }));
    expect(onOpenLegal).toHaveBeenCalledWith("terms");
  });

  it("transitions to email verification step after signup requires confirmation", async () => {
    signUpMock.mockResolvedValueOnce({ data: { session: null }, error: null });
    render(<AuthScreen onOpenLegal={vi.fn()} />);

    fireEvent.click(screen.getByRole("tab", { name: "Daftar" }));
    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "budi@example.com" },
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "rahasia123" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Buat Akun" }));

    await waitFor(() => {
      expect(screen.getByText("Cek kotak masuk Anda")).toBeTruthy();
    });
    expect(screen.getByText("budi@example.com")).toBeTruthy();
    expect(signUpMock).toHaveBeenCalledTimes(1);
  });

  it("handles forgot-password flow and shows initialError", async () => {
    resetPasswordMock.mockResolvedValueOnce({ error: null });
    render(
      <AuthScreen
        initialError="Masuk dengan Google dibatalkan."
        onOpenLegal={vi.fn()}
      />,
    );

    expect(screen.getByText("Masuk dengan Google dibatalkan.")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Lupa password?" }));
    expect(screen.getByText("Lupa password?")).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "sari@example.com" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Kirim Tautan Atur Ulang" }),
    );

    await waitFor(() => {
      expect(screen.getByText("Cek email pemulihan Anda")).toBeTruthy();
    });
    expect(resetPasswordMock).toHaveBeenCalledWith(
      "sari@example.com",
      expect.objectContaining({ redirectTo: expect.stringContaining("/auth/confirm") }),
    );
  });

  it("shows Indonesian error when POST /api/auth/google returns 503", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      Response.json({ ok: false, code: "google_not_configured" }, { status: 503 }),
    );
    render(<AuthScreen onOpenLegal={vi.fn()} />);

    fireEvent.click(
      screen.getByRole("button", { name: /Lanjutkan dengan Google/i }),
    );

    await waitFor(() => {
      expect(
        screen.getByText(/Masuk dengan Google sedang dalam konfigurasi/i),
      ).toBeTruthy();
    });
  });
});
