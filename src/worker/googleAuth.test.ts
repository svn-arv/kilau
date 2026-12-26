import { describe, expect, it } from "vitest";
import {
  buildClearOAuthCookieHeader,
  buildGoogleAuthUrl,
  buildOAuthCookieHeader,
  encodeOAuthCookiePayload,
  exchangeGoogleCodeForIdToken,
  parseOAuthCookie,
  sha256Hex,
} from "./googleAuth";

describe("googleAuth helpers", () => {
  it("hashes nonce with lowercase hex sha256", async () => {
    const digest = await sha256Hex("hello-karatku");
    expect(digest).toMatch(/^[0-9a-f]{64}$/);
    expect(digest).toBe(await sha256Hex("hello-karatku"));
  });

  it("builds Google OAuth authorize URL pointing to karatku callback", () => {
    const url = new URL(
      buildGoogleAuthUrl({
        clientId: "cid-123",
        redirectUri: "https://karatku.my.id/api/auth/google/callback",
        state: "st-abc",
        hashedNonce: "hn-xyz",
      }),
    );

    expect(url.origin + url.pathname).toBe(
      "https://accounts.google.com/o/oauth2/v2/auth",
    );
    expect(url.searchParams.get("client_id")).toBe("cid-123");
    expect(url.searchParams.get("redirect_uri")).toBe(
      "https://karatku.my.id/api/auth/google/callback",
    );
    expect(url.searchParams.get("response_type")).toBe("code");
    expect(url.searchParams.get("scope")).toBe("openid email profile");
    expect(url.searchParams.get("state")).toBe("st-abc");
    expect(url.searchParams.get("nonce")).toBe("hn-xyz");
  });

  it("encodes, parses, and clears OAuth state/nonce cookie", () => {
    const encoded = encodeOAuthCookiePayload({ state: "s1", nonce: "n2" });
    expect(encoded).toBe("s1.n2");

    const header = buildOAuthCookieHeader({ state: "s1", nonce: "n2" }, true);
    expect(header).toContain("karatku_google_oauth=s1.n2");
    expect(header).toContain("HttpOnly");
    expect(header).toContain("SameSite=Lax");
    expect(header).toContain("Secure");

    const parsed = parseOAuthCookie(`foo=bar; karatku_google_oauth=s1.n2; baz=1`);
    expect(parsed).toEqual({ state: "s1", nonce: "n2" });
    expect(parseOAuthCookie("foo=bar")).toBeNull();
    expect(parseOAuthCookie("karatku_google_oauth=malformed")).toBeNull();

    const cleared = buildClearOAuthCookieHeader(false);
    expect(cleared).toContain("Max-Age=0");
    expect(cleared).not.toContain("Secure");
  });

  it("exchanges authorization code for Google id_token", async () => {
    const mockFetch: typeof fetch = async (input, init) => {
      expect(String(input)).toBe("https://oauth2.googleapis.com/token");
      expect(init?.method).toBe("POST");
      const form = new URLSearchParams(String(init?.body ?? ""));
      expect(form.get("code")).toBe("code-123");
      expect(form.get("grant_type")).toBe("authorization_code");
      return Response.json({ id_token: "header.payload.sig" });
    };

    const result = await exchangeGoogleCodeForIdToken({
      code: "code-123",
      clientId: "cid",
      clientSecret: "csec",
      redirectUri: "https://karatku.my.id/api/auth/google/callback",
      fetchImpl: mockFetch,
    });
    expect(result).toEqual({ idToken: "header.payload.sig" });
  });

  it("throws descriptive error when Google token exchange fails", async () => {
    const mockFetch: typeof fetch = async () =>
      Response.json(
        { error: "invalid_grant", error_description: "Code was already redeemed" },
        { status: 400 },
      );

    await expect(
      exchangeGoogleCodeForIdToken({
        code: "used-code",
        clientId: "cid",
        clientSecret: "csec",
        redirectUri: "https://karatku.my.id/api/auth/google/callback",
        fetchImpl: mockFetch,
      }),
    ).rejects.toThrow("Code was already redeemed");
  });
});
