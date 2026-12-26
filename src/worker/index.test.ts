import { afterEach, describe, expect, it, vi } from "vitest";
import { app } from "./index";

function createTestEnv(overrides: Partial<Env> = {}): Env {
  return {
    SUPABASE_URL: "https://example.supabase.co",
    SUPABASE_SECRET_KEY: "sb_secret_test",
    GOOGLE_CLIENT_ID: "google-client-id.apps.googleusercontent.com",
    GOOGLE_CLIENT_SECRET: "google-client-secret",
    MAYAR_API_KEY: "",
    MAYAR_WEBHOOK_TOKEN: "",
    RESEND_API_KEY: "",
    ...overrides,
  } as unknown as Env;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("Worker HTTP routes", () => {
  it("GET /api/health returns service status, version, and security headers", async () => {
    const res = await app.fetch(
      new Request("https://karatku.my.id/api/health"),
      createTestEnv(),
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(res.headers.get("X-Frame-Options")).toBe("DENY");
    expect(res.headers.get("Referrer-Policy")).toBe(
      "strict-origin-when-cross-origin",
    );
    const body = (await res.json()) as {
      ok: boolean;
      service: string;
      version: string;
    };
    expect(body.ok).toBe(true);
    expect(body.service).toBe("karatku");
    expect(body.version).toMatch(/^\d+\.\d+\.\d+/);
  });

  it("POST /api/auth/google returns 503 when Google secrets are missing", async () => {
    const res = await app.fetch(
      new Request("https://karatku.my.id/api/auth/google", { method: "POST" }),
      createTestEnv({ GOOGLE_CLIENT_ID: "", GOOGLE_CLIENT_SECRET: "" }),
    );
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({
      ok: false,
      code: "google_not_configured",
    });
  });

  it("POST /api/auth/google returns Google URL and sets HttpOnly state/nonce cookie", async () => {
    const res = await app.fetch(
      new Request("https://karatku.my.id/api/auth/google", { method: "POST" }),
      createTestEnv(),
    );
    expect(res.status).toBe(200);
    const cookie = res.headers.get("Set-Cookie") ?? "";
    expect(cookie).toContain("karatku_google_oauth=");
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("SameSite=Lax");
    expect(cookie).toContain("Secure");

    const body = (await res.json()) as { ok: boolean; url: string };
    expect(body.ok).toBe(true);
    const authUrl = new URL(body.url);
    expect(authUrl.origin).toBe("https://accounts.google.com");
    expect(authUrl.searchParams.get("redirect_uri")).toBe(
      "https://karatku.my.id/api/auth/google/callback",
    );
    expect(authUrl.searchParams.get("nonce")).toMatch(/^[0-9a-f]{64}$/);
  });

  it("GET /api/auth/google redirects to Google with cookie", async () => {
    const res = await app.fetch(
      new Request("https://karatku.my.id/api/auth/google"),
      createTestEnv(),
    );
    expect(res.status).toBe(302);
    expect(res.headers.get("Location")).toContain(
      "https://accounts.google.com/o/oauth2/v2/auth",
    );
    expect(res.headers.get("Set-Cookie")).toContain("karatku_google_oauth=");
  });

  it("POST /api/auth/google/callback rejects mismatched state and clears cookie", async () => {
    const res = await app.fetch(
      new Request("https://karatku.my.id/api/auth/google/callback", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: "karatku_google_oauth=expected-state.raw-nonce",
        },
        body: JSON.stringify({ code: "auth-code", state: "wrong-state" }),
      }),
      createTestEnv(),
    );
    expect(res.status).toBe(400);
    expect(res.headers.get("Set-Cookie")).toContain("Max-Age=0");
    expect(await res.json()).toEqual({
      ok: false,
      code: "google_state_invalid",
    });
  });

  it("POST /api/auth/google/callback exchanges code for idToken and nonce", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      Response.json({ id_token: "fake.jwt.token" }),
    );

    const res = await app.fetch(
      new Request("https://karatku.my.id/api/auth/google/callback", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: "karatku_google_oauth=good-state.raw-nonce-123",
        },
        body: JSON.stringify({ code: "google-code", state: "good-state" }),
      }),
      createTestEnv(),
    );

    expect(res.status).toBe(200);
    expect(res.headers.get("Set-Cookie")).toContain("Max-Age=0");
    expect(await res.json()).toEqual({
      ok: true,
      idToken: "fake.jwt.token",
      nonce: "raw-nonce-123",
    });
  });

  it("GET /api/auth/google/callback redirects with google_cancelled on access_denied", async () => {
    const res = await app.fetch(
      new Request(
        "https://karatku.my.id/api/auth/google/callback?error=access_denied",
      ),
      createTestEnv(),
    );
    expect(res.status).toBe(302);
    expect(res.headers.get("Location")).toBe(
      "https://karatku.my.id/?auth_error=google_cancelled",
    );
    expect(res.headers.get("Set-Cookie")).toContain("Max-Age=0");
  });

  it("GET /api/auth/google/callback redirects to hash fragment on success", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      Response.json({ id_token: "id.tok.val" }),
    );

    const res = await app.fetch(
      new Request(
        "https://karatku.my.id/api/auth/google/callback?code=c1&state=s1",
        {
          headers: {
            Cookie: "karatku_google_oauth=s1.n1",
          },
        },
      ),
      createTestEnv(),
    );
    expect(res.status).toBe(302);
    expect(res.headers.get("Location")).toBe(
      "https://karatku.my.id/#google_id_token=id.tok.val&google_nonce=n1",
    );
    expect(res.headers.get("Set-Cookie")).toContain("Max-Age=0");
  });

  it("DELETE /api/account returns 401 without valid Bearer token", async () => {
    const res = await app.fetch(
      new Request("https://karatku.my.id/api/account", { method: "DELETE" }),
      createTestEnv(),
    );
    expect(res.status).toBe(401);
  });

  it("DELETE /api/account rejects non-UUID user ids from upstream", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      Response.json({ id: "../admin" }),
    );
    const res = await app.fetch(
      new Request("https://karatku.my.id/api/account", {
        method: "DELETE",
        headers: { Authorization: "Bearer spoofed" },
      }),
      createTestEnv(),
    );
    expect(res.status).toBe(401);
  });

  it("DELETE /api/account deletes user storage files and auth user", async () => {
    const userId = "11111111-2222-4333-8444-555555555555";
    const calls: Array<{ url: string; method: string }> = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      calls.push({ url, method });

      if (url.endsWith("/auth/v1/user")) {
        return Response.json({ id: userId });
      }
      if (url.endsWith("/storage/v1/object/list/asset-documents")) {
        return Response.json([{ name: "receipt.jpg", id: "obj-1" }]);
      }
      if (url.endsWith("/storage/v1/object/asset-documents") && method === "DELETE") {
        return Response.json([]);
      }
      if (url.endsWith(`/auth/v1/admin/users/${userId}`) && method === "DELETE") {
        return new Response(null, { status: 200 });
      }
      return new Response("unexpected", { status: 500 });
    });

    const res = await app.fetch(
      new Request("https://karatku.my.id/api/account", {
        method: "DELETE",
        headers: { Authorization: "Bearer valid-jwt" },
      }),
      createTestEnv(),
    );

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(calls.map((c) => `${c.method} ${new URL(c.url).pathname}`)).toEqual([
      "GET /auth/v1/user",
      "POST /storage/v1/object/list/asset-documents",
      "DELETE /storage/v1/object/asset-documents",
      `DELETE /auth/v1/admin/users/${userId}`,
    ]);
  });

  it("POST /api/prices/sync returns 401 without auth and 503 without secrets", async () => {
    const unconfigured = await app.fetch(
      new Request("https://karatku.my.id/api/prices/sync", { method: "POST" }),
      createTestEnv({ SUPABASE_SECRET_KEY: "" }),
    );
    expect(unconfigured.status).toBe(503);

    const unauth = await app.fetch(
      new Request("https://karatku.my.id/api/prices/sync", { method: "POST" }),
      createTestEnv(),
    );
    expect(unauth.status).toBe(401);
  });
});
