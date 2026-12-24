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

async function verifySupabaseUser(
  supabaseUrl: string,
  secretOrApiKey: string,
  authHeader: string | undefined,
): Promise<boolean> {
  if (!authHeader?.startsWith("Bearer ")) return false;
  const res = await fetch(`${supabaseUrl}/auth/v1/user`, {
    headers: {
      apikey: secretOrApiKey,
      Authorization: authHeader,
    },
  });
  return res.ok;
}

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

  const isAuthorized = await verifySupabaseUser(
    supabaseUrl,
    supabaseSecretKey,
    c.req.header("Authorization"),
  );
  if (!isAuthorized) {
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
