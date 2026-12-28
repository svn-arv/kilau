import { useEffect, useState, type FormEvent } from "react";
import { Bell, Check, Lock, RefreshCw, Trash2 } from "lucide-react";
import type { EntitlementState } from "../../shared/entitlements";
import { formatGrams, formatIdr } from "../../shared/gold";
import type { PriceAlertRow, PriceSnapshotRow, UserProfile } from "../lib/api";
import { useI18n } from "../lib/i18n";
import { getPriceSourceLabels } from "../lib/labels";
import { CurrencyInput } from "./FormattedInputs";

interface PricesViewProps {
  profile: UserProfile;
  snapshots: PriceSnapshotRow[];
  syncing: boolean;
  syncMessage: string | null;
  entitlement: EntitlementState;
  alerts: PriceAlertRow[];
  onSyncPrices: () => Promise<void>;
  onSaveManualPrice: (valueIdr: number | null) => Promise<void>;
  onCreateAlert: (input: {
    source: "antam" | "ubs" | "galeri24" | "spot_xau_idr";
    denominationG: number | null;
    targetBuybackIdr: number;
    direction: "above" | "below";
  }) => Promise<void>;
  onDeleteAlert: (id: string) => Promise<void>;
  onOpenProPaywall: (highlight?: string) => void;
}

export function PricesView({
  profile,
  snapshots,
  syncing,
  syncMessage,
  entitlement,
  alerts,
  onSyncPrices,
  onSaveManualPrice,
  onCreateAlert,
  onDeleteAlert,
  onOpenProPaywall,
}: PricesViewProps) {
  const { locale, pick } = useI18n();
  const priceSourceLabels = getPriceSourceLabels(locale);

  const [manualInput, setManualInput] = useState<number | null>(
    profile.manual_24k_buyback_idr
      ? Number(profile.manual_24k_buyback_idr)
      : null,
  );
  const [activeSource, setActiveSource] = useState<string>("all");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [alertSource, setAlertSource] = useState<
    "antam" | "ubs" | "galeri24" | "spot_xau_idr"
  >("antam");
  const [alertDirection, setAlertDirection] = useState<"above" | "below">(
    "above",
  );
  const [alertTargetIdr, setAlertTargetIdr] = useState<number | null>(null);
  const [savingAlert, setSavingAlert] = useState(false);
  const [alertError, setAlertError] = useState<string | null>(null);

  useEffect(() => {
    setManualInput(
      profile.manual_24k_buyback_idr
        ? Number(profile.manual_24k_buyback_idr)
        : null,
    );
  }, [profile.manual_24k_buyback_idr]);

  const grouped = snapshots.reduce<Record<string, PriceSnapshotRow[]>>(
    (acc, row) => {
      acc[row.source] = acc[row.source] ?? [];
      acc[row.source].push(row);
      return acc;
    },
    {},
  );

  const sourceKeys = Object.keys(grouped);
  const effectiveSource =
    activeSource === "all" || sourceKeys.includes(activeSource)
      ? activeSource
      : "all";
  const visibleSources =
    effectiveSource === "all"
      ? sourceKeys
      : sourceKeys.filter((s) => s === effectiveSource);

  const latestFetchedMs = snapshots.reduce<number>((max, row) => {
    const ms = Date.parse(row.fetchedAt);
    return Number.isFinite(ms) && ms > max ? ms : max;
  }, 0);
  const ageHours =
    latestFetchedMs > 0 ? (Date.now() - latestFetchedMs) / 3_600_000 : null;
  const isStale = ageHours !== null && ageHours > 24;
  const ageLabel =
    ageHours === null
      ? null
      : ageHours < 1
        ? pick("baru saja", "just now")
        : ageHours < 24
          ? pick(`${Math.floor(ageHours)} jam lalu`, `${Math.floor(ageHours)}h ago`)
          : pick(
              `${Math.floor(ageHours / 24)} hari lalu`,
              `${Math.floor(ageHours / 24)}d ago`,
            );

  async function handleSave(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setSaved(false);
    try {
      await onSaveManualPrice(manualInput && manualInput > 0 ? manualInput : null);
      setSaved(true);
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateAlertSubmit(event: FormEvent) {
    event.preventDefault();
    if (!entitlement.isPro) {
      onOpenProPaywall(
        pick("Alert Harga Buyback Harian", "Daily Buyback Target Alerts"),
      );
      return;
    }
    if (!alertTargetIdr || alertTargetIdr <= 0) {
      setAlertError(
        pick(
          "Masukkan target harga buyback per gram.",
          "Enter a target buyback price per gram.",
        ),
      );
      return;
    }
    setSavingAlert(true);
    setAlertError(null);
    try {
      await onCreateAlert({
        source: alertSource,
        denominationG: alertSource === "spot_xau_idr" ? null : 1,
        targetBuybackIdr: alertTargetIdr,
        direction: alertDirection,
      });
      setAlertTargetIdr(null);
    } catch (err) {
      setAlertError(
        err instanceof Error
          ? err.message
          : pick("Gagal menyimpan alert harga.", "Failed to save price alert."),
      );
    } finally {
      setSavingAlert(false);
    }
  }

  return (
    <div className="animate-view space-y-4">
      <div className="flex items-center justify-between gap-2 px-0.5">
        <div className="min-w-0">
          <p className="text-[13px] text-[var(--ink-muted)]">
            {pick(
              "Sinkron harian 09:00 WIB · spot XAU/IDR",
              "Daily sync 09:00 WIB · spot XAU/IDR",
            )}
          </p>
          {ageLabel && (
            <p
              className={`tnum text-[11px] ${
                isStale
                  ? "font-medium text-[var(--hematite)]"
                  : "text-[var(--ink-tertiary)]"
              }`}
            >
              {pick("Terakhir diperbarui", "Last updated")} {ageLabel}
              {isStale ? pick(" (perlu disegarkan)", " (refresh recommended)") : ""}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={() => void onSyncPrices()}
          disabled={syncing}
          className="ios-press inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[var(--well)] px-3 py-1.5 text-[12px] font-medium text-[var(--ink)] disabled:opacity-50"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`}
          />
          {syncing ? pick("Memuat", "Loading") : pick("Perbarui", "Refresh")}
        </button>
      </div>

      {syncMessage && (
        <p className="rounded-xl bg-[var(--well)] px-3.5 py-2.5 text-[13px] text-[var(--ink-secondary)]">
          {syncMessage}
        </p>
      )}

      <section>
        <p className="group-label mb-1.5 px-4">
          {pick("Acuan Manual 24K/g", "Manual 24K/g Reference")}
        </p>
        <form onSubmit={handleSave} className="mineral-group flex gap-2 p-2.5">
          <CurrencyInput
            allowEmpty
            value={manualInput}
            onChange={(val) => {
              setManualInput(val);
              setSaved(false);
            }}
            placeholder={pick(
              "Kosongkan untuk otomatis",
              "Leave blank for automatic",
            )}
            className="min-w-0 flex-1"
          />
          <button
            type="submit"
            disabled={saving}
            className="btn-primary inline-flex shrink-0 items-center gap-1 rounded-[12px] px-4 text-[14px]"
          >
            {saved ? <Check className="h-4 w-4" /> : null}
            {saving
              ? "..."
              : saved
                ? pick("Tersimpan", "Saved")
                : pick("Simpan", "Save")}
          </button>
        </form>
        <p className="mt-1.5 px-4 text-[12px] text-[var(--ink-muted)]">
          {pick(
            "Menggantikan harga otomatis untuk perhiasan dan fallback LM.",
            "Overrides automatic pricing for jewelry and gold bar fallback.",
          )}
        </p>
      </section>

      {/* Pro Price Target Alerts */}
      <section>
        <div className="mb-1.5 flex items-center justify-between px-4">
          <p className="group-label">
            {pick("Alert Harga Buyback (1g)", "Buyback Price Alerts (1g)")}
          </p>
          {!entitlement.isPro && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--accent)]">
              <Lock className="h-2.5 w-2.5" />
              Pro
            </span>
          )}
        </div>
        {entitlement.isPro ? (
          <div className="mineral-group space-y-2.5 p-3">
            <form onSubmit={handleCreateAlertSubmit} className="space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={alertSource}
                  onChange={(e) =>
                    setAlertSource(
                      e.target.value as
                        | "antam"
                        | "ubs"
                        | "galeri24"
                        | "spot_xau_idr",
                    )
                  }
                  className="mineral-input text-[13px]"
                >
                  <option value="antam">Antam (1g)</option>
                  <option value="galeri24">Galeri 24 (1g)</option>
                  <option value="ubs">UBS (1g)</option>
                  <option value="spot_xau_idr">Spot XAU/IDR</option>
                </select>
                <select
                  value={alertDirection}
                  onChange={(e) =>
                    setAlertDirection(e.target.value as "above" | "below")
                  }
                  className="mineral-input text-[13px]"
                >
                  <option value="above">
                    {pick("Naik ≥ target", "Rises ≥ target")}
                  </option>
                  <option value="below">
                    {pick("Turun ≤ target", "Drops ≤ target")}
                  </option>
                </select>
              </div>
              <div className="flex gap-2">
                <CurrencyInput
                  allowEmpty
                  value={alertTargetIdr}
                  onChange={setAlertTargetIdr}
                  placeholder={pick(
                    "Target buyback/g (mis. 2.500.000)",
                    "Target buyback/g (e.g. 2.500.000)",
                  )}
                  className="min-w-0 flex-1"
                />
                <button
                  type="submit"
                  disabled={savingAlert}
                  className="btn-secondary shrink-0 rounded-[12px] px-3.5 text-[13px]"
                >
                  {savingAlert ? "..." : pick("Pasang", "Set")}
                </button>
              </div>
              {alertError && (
                <p className="text-[12px] text-[var(--hematite)]">{alertError}</p>
              )}
            </form>
            {alerts.length > 0 && (
              <ul className="divide-y divide-[var(--sep)] border-t border-[var(--sep)] pt-1">
                {alerts.map((alert) => (
                  <li
                    key={alert.id}
                    className="flex items-center justify-between gap-2 py-2 text-[13px]"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <Bell className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
                      <span className="truncate text-[var(--ink)]">
                        {priceSourceLabels[
                          alert.source as keyof typeof priceSourceLabels
                        ] ?? alert.source}{" "}
                        {alert.direction === "below" ? "≤" : "≥"}{" "}
                        <strong className="tnum">
                          {formatIdr(Math.round(Number(alert.target_buyback_idr)))}
                        </strong>
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void onDeleteAlert(alert.id)}
                      aria-label={pick("Hapus alert", "Delete alert")}
                      className="ios-press flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[var(--ink-muted)] hover:bg-[var(--hematite-bg)] hover:text-[var(--hematite)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : (
          <button
            type="button"
            onClick={() =>
              onOpenProPaywall(
                pick(
                  "Alert Harga Buyback Harian",
                  "Daily Buyback Target Alerts",
                ),
              )
            }
            className="ios-row mineral-group flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
          >
            <div className="flex items-center gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
                <Bell className="h-4 w-4" />
              </span>
              <div>
                <p className="text-[14px] font-medium text-[var(--ink)]">
                  {pick(
                    "Pasang Target Harga Buyback",
                    "Set Buyback Target Alerts",
                  )}
                </p>
                <p className="text-[12px] text-[var(--ink-muted)]">
                  {pick(
                    "Terima email otomatis saat Antam/UBS/Galeri 24 tembus target",
                    "Get emailed when Antam/UBS/Galeri 24 hits your target",
                  )}
                </p>
              </div>
            </div>
          </button>
        )}
      </section>

      {sourceKeys.length > 0 && (
        <div className="no-scrollbar flex gap-1.5 overflow-x-auto py-0.5">
          <button
            type="button"
            onClick={() => setActiveSource("all")}
            className={`ios-press whitespace-nowrap rounded-full px-3.5 py-1.5 text-[13px] font-medium ${
              activeSource === "all"
                ? "bg-[var(--basalt)] text-[#f5f6f4]"
                : "bg-[var(--well)] text-[var(--ink-secondary)]"
            }`}
          >
            {pick("Semua", "All")}
          </button>
          {sourceKeys.map((src) => (
            <button
              key={src}
              type="button"
              onClick={() => setActiveSource(src)}
              className={`ios-press whitespace-nowrap rounded-full px-3.5 py-1.5 text-[13px] font-medium ${
                activeSource === src
                  ? "bg-[var(--basalt)] text-[#f5f6f4]"
                  : "bg-[var(--well)] text-[var(--ink-secondary)]"
              }`}
            >
              {priceSourceLabels[src as keyof typeof priceSourceLabels] ?? src}
            </button>
          ))}
        </div>
      )}

      {visibleSources.length === 0 ? (
        <section className="mineral-group p-8 text-center text-[13px] text-[var(--ink-muted)]">
          {pick(
            "Belum ada data harga. Ketuk Perbarui atau isi acuan manual di atas.",
            "No price data yet. Tap Refresh or set a manual reference above.",
          )}
        </section>
      ) : (
        visibleSources.map((source) => {
          const sorted = [...grouped[source]].sort(
            (a, b) => (a.denominationG ?? 0) - (b.denominationG ?? 0),
          );
          const label =
            priceSourceLabels[source as keyof typeof priceSourceLabels] ??
            source;
          return (
            <section key={source}>
              <div className="mb-1.5 flex items-baseline justify-between px-4">
                <p className="group-label">{label}</p>
                <span className="tnum text-[11px] text-[var(--ink-tertiary)]">
                  {sorted[0]?.priceDate}
                </span>
              </div>
              <div className="mineral-group overflow-hidden">
                <table className="w-full text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-[var(--sep)] text-[11px] font-medium text-[var(--ink-muted)]">
                      <th className="px-4 py-2.5 font-medium">
                        {pick("Berat", "Weight")}
                      </th>
                      <th className="px-2 py-2.5 text-right font-medium">
                        {pick("Jual", "Sell")}
                      </th>
                      <th className="px-2 py-2.5 text-right font-medium">
                        Buyback
                      </th>
                      <th className="px-4 py-2.5 text-right font-medium">
                        Spread
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {sorted.map((row, idx) => {
                      const spreadPct =
                        row.sellPriceIdr && row.sellPriceIdr > 0
                          ? ((row.sellPriceIdr - row.buybackPriceIdr) /
                              row.sellPriceIdr) *
                            100
                          : null;
                      return (
                        <tr
                          key={`${source}-${row.denominationG ?? "gram"}`}
                          className={
                            idx < sorted.length - 1
                              ? "border-b border-[var(--sep)]"
                              : ""
                          }
                        >
                          <td className="tnum px-4 py-2.5 font-medium text-[var(--ink)]">
                            {row.denominationG === null
                              ? "/g"
                              : formatGrams(row.denominationG)}
                          </td>
                          <td className="tnum px-2 py-2.5 text-right text-[var(--ink-secondary)]">
                            {row.sellPriceIdr
                              ? formatIdr(Math.round(row.sellPriceIdr))
                              : "—"}
                          </td>
                          <td className="tnum px-2 py-2.5 text-right font-medium text-[var(--ink)]">
                            {formatIdr(Math.round(row.buybackPriceIdr))}
                          </td>
                          <td className="tnum px-4 py-2.5 text-right text-[var(--ink-muted)]">
                            {spreadPct !== null
                              ? `${spreadPct.toFixed(1)}%`
                              : "—"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          );
        })
      )}
    </div>
  );
}
