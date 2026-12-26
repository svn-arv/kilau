import { describe, expect, it } from "vitest";
import {
  formatAuthError,
  getAuthConfirmCopy,
  isAuthConfirmType,
  parseAuthConfirmLocation,
} from "./authConfirm";

describe("parseAuthConfirmLocation", () => {
  it("returns inactive for non-confirm paths", () => {
    expect(parseAuthConfirmLocation("/", "?token_hash=abc&type=signup")).toEqual({
      active: false,
    });
    expect(parseAuthConfirmLocation("/settings", "")).toEqual({
      active: false,
    });
  });

  it("parses valid /auth/confirm token_hash and type", () => {
    expect(
      parseAuthConfirmLocation(
        "/auth/confirm",
        "?token_hash=pkce_12345&type=signup",
      ),
    ).toEqual({
      active: true,
      status: "ready",
      params: {
        tokenHash: "pkce_12345",
        type: "signup",
      },
    });

    expect(
      parseAuthConfirmLocation(
        "/auth/confirm/",
        "?token_hash=tok_999&type=recovery",
      ),
    ).toEqual({
      active: true,
      status: "ready",
      params: {
        tokenHash: "tok_999",
        type: "recovery",
      },
    });
  });

  it("returns error when token_hash or type is missing or unsupported", () => {
    const missingToken = parseAuthConfirmLocation("/auth/confirm", "?type=signup");
    expect(missingToken.active).toBe(true);
    expect(missingToken.active && missingToken.status).toBe("error");

    const invalidType = parseAuthConfirmLocation(
      "/auth/confirm",
      "?token_hash=abc&type=unknown",
    );
    expect(invalidType.active).toBe(true);
    expect(invalidType.active && invalidType.status).toBe("error");
  });

  it("surfaces error_description from query or hash", () => {
    const res = parseAuthConfirmLocation(
      "/auth/confirm",
      "",
      "#error=access_denied&error_description=Email+link+is+invalid+or+has+expired",
    );
    expect(res).toEqual({
      active: true,
      status: "error",
      message:
        "Tautan sudah kedaluwarsa atau pernah digunakan. Silakan minta tautan baru.",
    });
  });
});

describe("isAuthConfirmType & getAuthConfirmCopy", () => {
  it("validates supported OTP types", () => {
    expect(isAuthConfirmType("signup")).toBe(true);
    expect(isAuthConfirmType("magiclink")).toBe(true);
    expect(isAuthConfirmType("recovery")).toBe(true);
    expect(isAuthConfirmType("email_change")).toBe(true);
    expect(isAuthConfirmType("invite")).toBe(true);
    expect(isAuthConfirmType("email")).toBe(true);
    expect(isAuthConfirmType("sms")).toBe(false);
    expect(isAuthConfirmType(null)).toBe(false);
  });

  it("provides Indonesian copy for each confirm type", () => {
    expect(getAuthConfirmCopy("signup").buttonLabel).toContain("Konfirmasi");
    expect(getAuthConfirmCopy("magiclink").buttonLabel).toContain("Masuk");
    expect(getAuthConfirmCopy("recovery").buttonLabel).toContain("Password");
    expect(getAuthConfirmCopy("email_change").buttonLabel).toContain("Perubahan");
    expect(getAuthConfirmCopy("invite").buttonLabel).toContain("Undangan");
  });
});

describe("formatAuthError", () => {
  it("maps common Supabase errors to Bahasa Indonesia", () => {
    expect(formatAuthError("Invalid login credentials")).toBe(
      "Email atau password tidak sesuai.",
    );
    expect(formatAuthError("Email not confirmed")).toContain("belum dikonfirmasi");
    expect(formatAuthError("Token has expired or is invalid")).toContain(
      "kedaluwarsa",
    );
  });
});
