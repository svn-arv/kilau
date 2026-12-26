import { Hono } from "hono";
import { processDailyPriceAlerts } from "./alerts";
import {
  activateSubscriptionInSupabase,
  createMayarCheckoutLink,
  isPaidPlanKey,
  parseMayarPaidWebhook,
} from "./billing";
import {
  buildClearOAuthCookieHeader,
  buildGoogleAuthUrl,
  buildOAuthCookieHeader,
  exchangeGoogleCodeForIdToken,
  generateRandomToken,
  parseOAuthCookie,
  sha256Hex,
  timingSafeEqualString,
} from "./googleAuth";
import {
  fetchDailyPriceSnapshots,
  getWibDateIso,
  replaceDailySnapshotsInSupabase,
} from "./prices";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const app = new Hono<{ Bindings: Env }>();

app.use("/api/*", async (c, next) => {
  await next();
  c.header("Cache-Control", "no-store");
  c.header("X-Content-Type-Options", "nosniff");
  c.header("Referrer-Policy", "strict-origin-when-cross-origin");
  c.header("X-Frame-Options", "DENY");
});

app.get("/api/health", (c) => {
  return c.json({ ok: true, service: "karatku", version: __APP_VERSION__ });
});

app.post("/api/auth/google", async (c) => {
  const reqUrl = new URL(c.req.url);
  const origin = reqUrl.origin;
  const clientId = c.env.GOOGLE_CLIENT_ID;
  const clientSecret = c.env.GOOGLE_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    return c.json(
      { ok: false, code: "google_not_configured" },
      503,
    );
  }

  const state = generateRandomToken(24);
  const nonce = generateRandomToken(24);
  const hashedNonce = await sha256Hex(nonce);
  const isHttps = reqUrl.protocol === "https:";
  const redirectUri = `${origin}/api/auth/google/callback`;

  const authUrl = buildGoogleAuthUrl({
    clientId,
    redirectUri,
    state,
    hashedNonce,
  });

  const res = c.json({ ok: true, url: authUrl });
  res.headers.append(
    "Set-Cookie",
    buildOAuthCookieHeader({ state, nonce }, isHttps),
  );
  return res;
});

app.get("/api/auth/google", async (c) => {
  const reqUrl = new URL(c.req.url);
  const origin = reqUrl.origin;
  const clientId = c.env.GOOGLE_CLIENT_ID;
  const clientSecret = c.env.GOOGLE_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    return c.redirect(`${origin}/?auth_error=google_not_configured`, 302);
  }

  const state = generateRandomToken(24);
  const nonce = generateRandomToken(24);
  const hashedNonce = await sha256Hex(nonce);
  const isHttps = reqUrl.protocol === "https:";
  const redirectUri = `${origin}/api/auth/google/callback`;

  const authUrl = buildGoogleAuthUrl({
    clientId,
    redirectUri,
    state,
    hashedNonce,
  });

  const res = c.redirect(authUrl, 302);
  res.headers.append(
    "Set-Cookie",
    buildOAuthCookieHeader({ state, nonce }, isHttps),
  );
  return res;
});

app.post("/api/auth/google/callback", async (c) => {
  const reqUrl = new URL(c.req.url);
  const origin = reqUrl.origin;
  const isHttps = reqUrl.protocol === "https:";
  const clearCookie = buildClearOAuthCookieHeader(isHttps);

  const jsonWithClear = (
    payload: Record<string, unknown>,
    status: 200 | 400 | 502 | 503 = 200,
  ) => {
    const res = c.json(payload, status);
    res.headers.append("Set-Cookie", clearCookie);
    return res;
  };

  const body = (await c.req.json().catch(() => ({}))) as {
    code?: string;
    state?: string;
  };
  const cookie = parseOAuthCookie(c.req.header("Cookie"));

  if (
    !body.code ||
    !body.state ||
    !cookie ||
    !timingSafeEqualString(cookie.state, body.state)
  ) {
    return jsonWithClear({ ok: false, code: "google_state_invalid" }, 400);
  }

  const clientId = c.env.GOOGLE_CLIENT_ID;
  const clientSecret = c.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    return jsonWithClear({ ok: false, code: "google_not_configured" }, 503);
  }

  try {
    const { idToken } = await exchangeGoogleCodeForIdToken({
      code: body.code,
      clientId,
      clientSecret,
      redirectUri: `${origin}/api/auth/google/callback`,
    });

    return jsonWithClear({
      ok: true,
      idToken,
      nonce: cookie.nonce,
    });
  } catch (err) {
    console.log(
      JSON.stringify({
        event: "google_oauth_exchange_failed",
        message: err instanceof Error ? err.message : String(err),
      }),
    );
    return jsonWithClear({ ok: false, code: "google_exchange_failed" }, 502);
  }
});

app.get("/api/auth/google/callback", async (c) => {
  const reqUrl = new URL(c.req.url);
  const origin = reqUrl.origin;
  const isHttps = reqUrl.protocol === "https:";
  const clearCookie = buildClearOAuthCookieHeader(isHttps);

  const redirectWithClear = (target: string) => {
    const res = c.redirect(target, 302);
    res.headers.append("Set-Cookie", clearCookie);
    return res;
  };

  const oauthError = reqUrl.searchParams.get("error");
  if (oauthError) {
    const code =
      oauthError === "access_denied" ? "google_cancelled" : "google_failed";
    return redirectWithClear(`${origin}/?auth_error=${code}`);
  }

  const code = reqUrl.searchParams.get("code");
  const state = reqUrl.searchParams.get("state");
  const cookie = parseOAuthCookie(c.req.header("Cookie"));

  if (!code || !state || !cookie || !timingSafeEqualString(cookie.state, state)) {
    return redirectWithClear(`${origin}/?auth_error=google_state_invalid`);
  }

  const clientId = c.env.GOOGLE_CLIENT_ID;
  const clientSecret = c.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    return redirectWithClear(`${origin}/?auth_error=google_not_configured`);
  }

  try {
    const { idToken } = await exchangeGoogleCodeForIdToken({
      code,
      clientId,
      clientSecret,
      redirectUri: `${origin}/api/auth/google/callback`,
    });

    const hash = new URLSearchParams({
      google_id_token: idToken,
      google_nonce: cookie.nonce,
    }).toString();

    return redirectWithClear(`${origin}/#${hash}`);
  } catch (err) {
    console.log(
      JSON.stringify({
        event: "google_oauth_exchange_failed",
        message: err instanceof Error ? err.message : String(err),
      }),
    );
    return redirectWithClear(`${origin}/?auth_error=google_exchange_failed`);
  }
});

async function getAuthenticatedUser(
  supabaseUrl: string,
  secretOrApiKey: string,
  authHeader: string | undefined,
): Promise<{ id: string; email: string } | null> {
  if (!authHeader?.startsWith("Bearer ")) return null;
  const res = await fetch(`${supabaseUrl}/auth/v1/user`, {
    headers: {
      apikey: secretOrApiKey,
      Authorization: authHeader,
    },
  });
  if (!res.ok) return null;
  const user = (await res.json()) as { id?: string; email?: string };
  if (typeof user.id !== "string" || !UUID_PATTERN.test(user.id)) {
    return null;
  }
  return { id: user.id, email: typeof user.email === "string" ? user.email : "" };
}

async function listBucketPaths(
  supabaseUrl: string,
  secretKey: string,
  prefix: string,
): Promise<string[]> {
  const res = await fetch(`${supabaseUrl}/storage/v1/object/list/asset-documents`, {
    method: "POST",
    headers: {
      apikey: secretKey,
      Authorization: `Bearer ${secretKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ prefix, limit: 1000 }),
  });
  if (!res.ok) return [];
  const entries = (await res.json()) as Array<{ name: string; id: string | null }>;
  const files: string[] = [];
  for (const entry of entries) {
    const fullPath = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.id === null) {
      files.push(...(await listBucketPaths(supabaseUrl, secretKey, fullPath)));
    } else {
      files.push(fullPath);
    }
  }
  return files;
}

app.post("/api/billing/checkout", async (c) => {
  const supabaseUrl = c.env.SUPABASE_URL;
  const supabaseSecretKey = c.env.SUPABASE_SECRET_KEY;
  const mayarApiKey = c.env.MAYAR_API_KEY;

  if (!supabaseUrl || !supabaseSecretKey) {
    return c.json({ ok: false, message: "Server belum dikonfigurasi." }, 503);
  }

  const user = await getAuthenticatedUser(
    supabaseUrl,
    supabaseSecretKey,
    c.req.header("Authorization"),
  );
  if (!user) {
    return c.json({ ok: false, message: "Sesi tidak valid." }, 401);
  }

  const body = (await c.req.json().catch(() => ({}))) as { plan?: unknown };
  if (!isPaidPlanKey(body.plan)) {
    return c.json({ ok: false, message: "Paket tidak valid." }, 400);
  }

  if (!mayarApiKey) {
    return c.json(
      {
        ok: false,
        code: "billing_not_configured",
        message:
          "Pembayaran QRIS otomatis sedang diaktifkan. Hubungi halo@karatku.my.id untuk aktivasi Pro Perintis.",
      },
      503,
    );
  }

  try {
    const origin = new URL(c.req.url).origin;
    const { checkoutUrl, transactionId } = await createMayarCheckoutLink({
      apiKey: mayarApiKey,
      userId: user.id,
      email: user.email || "pengguna@karatku.my.id",
      plan: body.plan,
      redirectUrl: `${origin}/?payment=success`,
    });

    console.log(
      JSON.stringify({
        event: "billing_checkout_created",
        userId: user.id,
        plan: body.plan,
        transactionId,
      }),
    );

    return c.json({ ok: true, checkoutUrl });
  } catch (err) {
    return c.json(
      {
        ok: false,
        message:
          err instanceof Error
            ? err.message
            : "Gagal membuat tautan pembayaran.",
      },
      502,
    );
  }
});

app.post("/api/billing/webhook", async (c) => {
  const supabaseUrl = c.env.SUPABASE_URL;
  const supabaseSecretKey = c.env.SUPABASE_SECRET_KEY;
  const webhookToken = c.env.MAYAR_WEBHOOK_TOKEN;

  if (!supabaseUrl || !supabaseSecretKey || !webhookToken) {
    return c.json({ ok: false, message: "Webhook belum dikonfigurasi." }, 503);
  }

  const reqUrl = new URL(c.req.url);
  const suppliedToken =
    c.req.header("x-callback-token") ||
    c.req.header("x-mayar-token") ||
    reqUrl.searchParams.get("token") ||
    "";

  if (!suppliedToken || !timingSafeEqualString(suppliedToken, webhookToken)) {
    return c.json({ ok: false, message: "Token webhook tidak valid." }, 401);
  }

  const body = (await c.req.json().catch(() => null)) as Record<
    string,
    unknown
  > | null;
  if (!body) {
    return c.json({ ok: false, message: "Payload tidak valid." }, 400);
  }

  const parsed = parseMayarPaidWebhook(body);
  if (!parsed) {
    return c.json({ ok: true, ignored: true });
  }

  try {
    const result = await activateSubscriptionInSupabase({
      supabaseUrl,
      supabaseSecretKey,
      provider: "mayar",
      eventId: parsed.eventId,
      userId: parsed.userId,
      plan: parsed.plan,
      amountIdr: parsed.amountIdr,
      rawPayload: body,
    });

    console.log(
      JSON.stringify({
        event: "billing_webhook_processed",
        provider: "mayar",
        userId: parsed.userId,
        plan: parsed.plan,
        duplicate: result.duplicate,
      }),
    );

    return c.json({ ok: true, ...result });
  } catch (err) {
    console.log(
      JSON.stringify({
        event: "billing_webhook_error",
        message: err instanceof Error ? err.message : String(err),
      }),
    );
    return c.json({ ok: false, message: "Gagal memproses pembayaran." }, 500);
  }
});

app.delete("/api/account", async (c) => {
  const supabaseUrl = c.env.SUPABASE_URL;
  const supabaseSecretKey = c.env.SUPABASE_SECRET_KEY;

  if (!supabaseUrl || !supabaseSecretKey) {
    return c.json(
      { ok: false, message: "Server belum dikonfigurasi." },
      503,
    );
  }

  const user = await getAuthenticatedUser(
    supabaseUrl,
    supabaseSecretKey,
    c.req.header("Authorization"),
  );
  if (!user) {
    return c.json({ ok: false, message: "Sesi tidak valid." }, 401);
  }
  const userId = user.id;

  const paths = await listBucketPaths(supabaseUrl, supabaseSecretKey, userId);
  if (paths.length > 0) {
    await fetch(`${supabaseUrl}/storage/v1/object/asset-documents`, {
      method: "DELETE",
      headers: {
        apikey: supabaseSecretKey,
        Authorization: `Bearer ${supabaseSecretKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ prefixes: paths }),
    });
  }

  const delRes = await fetch(`${supabaseUrl}/auth/v1/admin/users/${userId}`, {
    method: "DELETE",
    headers: {
      apikey: supabaseSecretKey,
      Authorization: `Bearer ${supabaseSecretKey}`,
    },
  });
  if (!delRes.ok) {
    return c.json(
      { ok: false, message: `Gagal menghapus akun (${delRes.status}).` },
      502,
    );
  }

  return c.json({ ok: true });
});

app.post("/api/prices/sync", async (c) => {
  const supabaseUrl = c.env.SUPABASE_URL;
  const supabaseSecretKey = c.env.SUPABASE_SECRET_KEY;

  if (!supabaseUrl || !supabaseSecretKey) {
    return c.json(
      {
        ok: false,
        message:
          "Server belum dikonfigurasi (SUPABASE_URL / SUPABASE_SECRET_KEY).",
      },
      503,
    );
  }

  const user = await getAuthenticatedUser(
    supabaseUrl,
    supabaseSecretKey,
    c.req.header("Authorization"),
  );
  if (!user) {
    return c.json({ ok: false, message: "Sesi tidak valid." }, 401);
  }

  const priceDate = getWibDateIso();
  const fetched = await fetchDailyPriceSnapshots(priceDate);
  if (fetched.rows.length === 0) {
    console.log(
      JSON.stringify({
        event: "gold_price_sync_empty",
        priceDate,
        errors: fetched.errors,
      }),
    );
    return c.json(
      {
        ok: false,
        message: "Gagal mengambil harga dari sumber publik.",
        errors: fetched.errors,
      },
      502,
    );
  }

  await replaceDailySnapshotsInSupabase({
    supabaseUrl,
    supabaseSecretKey,
    priceDate,
    rows: fetched.rows,
    sources: fetched.sources,
  });

  console.log(
    JSON.stringify({
      event: "gold_price_sync_ok",
      trigger: "http",
      priceDate,
      count: fetched.rows.length,
      sources: fetched.sources,
      errors: fetched.errors,
    }),
  );

  return c.json({
    ok: true,
    priceDate,
    count: fetched.rows.length,
    sources: fetched.sources,
    errors: fetched.errors,
  });
});

export default {
  fetch: app.fetch,
  async scheduled(
    controller: ScheduledController,
    env: Env,
    _ctx: ExecutionContext,
  ) {
    const priceDate = getWibDateIso(new Date(controller.scheduledTime));
    if (!env.SUPABASE_URL || !env.SUPABASE_SECRET_KEY) {
      console.log(
        JSON.stringify({
          event: "gold_price_sync_skipped",
          reason: "missing_supabase_secrets",
          cron: controller.cron,
          priceDate,
        }),
      );
      return;
    }

    const fetched = await fetchDailyPriceSnapshots(priceDate);
    let alertStats = { checked: 0, triggered: 0 };
    if (fetched.rows.length > 0) {
      await replaceDailySnapshotsInSupabase({
        supabaseUrl: env.SUPABASE_URL,
        supabaseSecretKey: env.SUPABASE_SECRET_KEY,
        priceDate,
        rows: fetched.rows,
        sources: fetched.sources,
      });

      alertStats = await processDailyPriceAlerts({
        supabaseUrl: env.SUPABASE_URL,
        supabaseSecretKey: env.SUPABASE_SECRET_KEY,
        resendApiKey: env.RESEND_API_KEY,
        rows: fetched.rows,
      });
    }

    console.log(
      JSON.stringify({
        event: "gold_price_sync_scheduled",
        cron: controller.cron,
        priceDate,
        count: fetched.rows.length,
        sources: fetched.sources,
        alerts: alertStats,
        errors: fetched.errors,
      }),
    );
  },
};
