import { Hono } from "hono";
import {
  fetchDailyPriceSnapshots,
  getWibDateIso,
  replaceDailySnapshotsInSupabase,
} from "./prices";

const app = new Hono<{ Bindings: Env }>();

app.get("/api/health", (c) => {
  return c.json({ ok: true, service: "karatku", version: __APP_VERSION__ });
});

async function getAuthenticatedUserId(
  supabaseUrl: string,
  secretOrApiKey: string,
  authHeader: string | undefined,
): Promise<string | null> {
  if (!authHeader?.startsWith("Bearer ")) return null;
  const res = await fetch(`${supabaseUrl}/auth/v1/user`, {
    headers: {
      apikey: secretOrApiKey,
      Authorization: authHeader,
    },
  });
  if (!res.ok) return null;
  const user = (await res.json()) as { id?: string };
  return typeof user.id === "string" ? user.id : null;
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

app.delete("/api/account", async (c) => {
  const supabaseUrl = c.env.SUPABASE_URL;
  const supabaseSecretKey = c.env.SUPABASE_SECRET_KEY;

  if (!supabaseUrl || !supabaseSecretKey) {
    return c.json(
      { ok: false, message: "Server belum dikonfigurasi." },
      503,
    );
  }

  const userId = await getAuthenticatedUserId(
    supabaseUrl,
    supabaseSecretKey,
    c.req.header("Authorization"),
  );
  if (!userId) {
    return c.json({ ok: false, message: "Sesi tidak valid." }, 401);
  }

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

  const userId = await getAuthenticatedUserId(
    supabaseUrl,
    supabaseSecretKey,
    c.req.header("Authorization"),
  );
  if (!userId) {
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
    if (fetched.rows.length > 0) {
      await replaceDailySnapshotsInSupabase({
        supabaseUrl: env.SUPABASE_URL,
        supabaseSecretKey: env.SUPABASE_SECRET_KEY,
        priceDate,
        rows: fetched.rows,
        sources: fetched.sources,
      });
    }

    console.log(
      JSON.stringify({
        event: "gold_price_sync_scheduled",
        cron: controller.cron,
        priceDate,
        count: fetched.rows.length,
        sources: fetched.sources,
        errors: fetched.errors,
      }),
    );
  },
};
