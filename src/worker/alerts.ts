import { formatIdr } from "../shared/gold";
import type { PriceSnapshotInsert } from "./prices";

interface ActiveAlertRow {
  id: string;
  user_id: string;
  source: string;
  denomination_g: number | null;
  target_buyback_idr: number;
  direction: "above" | "below";
  last_triggered_at: string | null;
}

const ALERT_COOLDOWN_MS = 24 * 60 * 60 * 1000;

export function matchAlertToPrice(
  alert: Pick<ActiveAlertRow, "source" | "denomination_g">,
  rows: PriceSnapshotInsert[],
): number | null {
  const denom = alert.denomination_g === null ? null : Number(alert.denomination_g);
  const exact = rows.find(
    (r) => r.source === alert.source && r.denomination_g === denom,
  );
  if (exact) return exact.buyback_price_idr;

  if (denom === null) {
    const oneGram = rows.find(
      (r) => r.source === alert.source && r.denomination_g === 1,
    );
    if (oneGram) return oneGram.buyback_price_idr;
  }
  return null;
}

export function shouldTriggerAlert(
  alert: Pick<
    ActiveAlertRow,
    "target_buyback_idr" | "direction" | "last_triggered_at"
  >,
  currentBuybackIdr: number,
  nowMs: number = Date.now(),
): boolean {
  if (alert.last_triggered_at) {
    const lastMs = Date.parse(alert.last_triggered_at);
    if (Number.isFinite(lastMs) && nowMs - lastMs < ALERT_COOLDOWN_MS) {
      return false;
    }
  }
  const target = Number(alert.target_buyback_idr);
  return alert.direction === "below"
    ? currentBuybackIdr <= target
    : currentBuybackIdr >= target;
}

export async function processDailyPriceAlerts(input: {
  supabaseUrl: string;
  supabaseSecretKey: string;
  resendApiKey?: string;
  rows: PriceSnapshotInsert[];
  fetchImpl?: typeof fetch;
}): Promise<{ checked: number; triggered: number }> {
  if (!input.resendApiKey || input.rows.length === 0) {
    return { checked: 0, triggered: 0 };
  }

  const fetcher = input.fetchImpl ?? fetch;
  const headers = {
    apikey: input.supabaseSecretKey,
    Authorization: `Bearer ${input.supabaseSecretKey}`,
    "Content-Type": "application/json",
  };

  const alertsRes = await fetcher(
    `${input.supabaseUrl}/rest/v1/price_alerts?is_active=eq.true&select=id,user_id,source,denomination_g,target_buyback_idr,direction,last_triggered_at`,
    { headers },
  );
  if (!alertsRes.ok) return { checked: 0, triggered: 0 };

  const alerts = (await alertsRes.json()) as ActiveAlertRow[];
  let triggered = 0;

  for (const alert of alerts) {
    const currentPrice = matchAlertToPrice(alert, input.rows);
    if (currentPrice === null || !shouldTriggerAlert(alert, currentPrice)) {
      continue;
    }

    const userRes = await fetcher(
      `${input.supabaseUrl}/rest/v1/users?id=eq.${encodeURIComponent(alert.user_id)}&select=email&limit=1`,
      { headers },
    );
    if (!userRes.ok) continue;
    const users = (await userRes.json()) as Array<{ email?: string }>;
    const email = users[0]?.email;
    if (!email) continue;

    const sourceLabel = alert.source.toUpperCase();
    const verb = alert.direction === "below" ? "turun ke" : "tembus";
    const subject = `Alert Harga Emas: ${sourceLabel} ${verb} ${formatIdr(Math.round(currentPrice))} — Karatku`;

    const mailRes = await fetcher("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${input.resendApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: "Karatku <noreply@karatku.my.id>",
        to: [email],
        subject,
        html: `<p>Harga buyback <strong>${sourceLabel}</strong> hari ini ${verb} <strong>${formatIdr(Math.round(currentPrice))}</strong> (target Anda: ${formatIdr(Math.round(Number(alert.target_buyback_idr)))}).</p><p><a href="https://karatku.my.id">Buka brankas Karatku Anda</a></p>`,
      }),
    });

    if (mailRes.ok) {
      triggered += 1;
      await fetcher(
        `${input.supabaseUrl}/rest/v1/price_alerts?id=eq.${encodeURIComponent(alert.id)}`,
        {
          method: "PATCH",
          headers,
          body: JSON.stringify({ last_triggered_at: new Date().toISOString() }),
        },
      );
    }
  }

  return { checked: alerts.length, triggered };
}
