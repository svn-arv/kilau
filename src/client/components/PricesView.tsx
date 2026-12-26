import { useEffect, useState, type FormEvent } from "react";
import { Check, RefreshCw } from "lucide-react";
import { formatGrams, formatIdr } from "../../shared/gold";
import type { PriceSnapshotRow, UserProfile } from "../lib/api";
import { PRICE_SOURCE_LABELS } from "../lib/labels";
import { CurrencyInput } from "./FormattedInputs";

interface PricesViewProps {
  profile: UserProfile;
  snapshots: PriceSnapshotRow[];
  syncing: boolean;
  syncMessage: string | null;
  onSyncPrices: () => Promise<void>;
  onSaveManualPrice: (valueIdr: number | null) => Promise<void>;
}

export function PricesView({
  profile,
  snapshots,
  syncing,
  syncMessage,
  onSyncPrices,
  onSaveManualPrice,
}: PricesViewProps) {
  const [manualInput, setManualInput] = useState<number | null>(
    profile.manual_24k_buyback_idr
      ? Number(profile.manual_24k_buyback_idr)
      : null,
  );
  const [activeSource, setActiveSource] = useState<string>("all");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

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
        ? "baru saja"
        : ageHours < 24
          ? `${Math.floor(ageHours)} jam lalu`
          : `${Math.floor(ageHours / 24)} hari lalu`;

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

  return (
    <div className="animate-view space-y-4">
      <div className="flex items-center justify-between gap-2 px-0.5">
        <div className="min-w-0">
          <p className="text-[13px] text-[var(--ink-muted)]">
            Sinkron harian 09:00 WIB &middot; spot XAU/IDR
          </p>
          {ageLabel && (
            <p
              className={`tnum text-[11px] ${
                isStale ? "font-medium text-[var(--hematite)]" : "text-[var(--ink-tertiary)]"
              }`}
            >
              Terakhir diperbarui {ageLabel}
              {isStale ? " (perlu disegarkan)" : ""}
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
          {syncing ? "Memuat" : "Perbarui"}
        </button>
      </div>

      {syncMessage && (
        <p className="rounded-xl bg-[var(--well)] px-3.5 py-2.5 text-[13px] text-[var(--ink-secondary)]">
          {syncMessage}
        </p>
      )}

      <section>
        <p className="group-label mb-1.5 px-4">Acuan Manual 24K/g</p>
        <form onSubmit={handleSave} className="mineral-group flex gap-2 p-2.5">
          <CurrencyInput
            allowEmpty
            value={manualInput}
            onChange={(val) => {
              setManualInput(val);
              setSaved(false);
            }}
            placeholder="Kosongkan untuk otomatis"
            className="min-w-0 flex-1"
          />
          <button
            type="submit"
            disabled={saving}
            className="btn-primary inline-flex shrink-0 items-center gap-1 rounded-[12px] px-4 text-[14px]"
          >
            {saved ? <Check className="h-4 w-4" /> : null}
            {saving ? "..." : saved ? "Tersimpan" : "Simpan"}
          </button>
        </form>
        <p className="mt-1.5 px-4 text-[12px] text-[var(--ink-muted)]">
          Menggantikan harga otomatis untuk perhiasan dan fallback LM.
        </p>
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
            Semua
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
              {PRICE_SOURCE_LABELS[src as keyof typeof PRICE_SOURCE_LABELS] ??
                src}
            </button>
          ))}
        </div>
      )}

      {visibleSources.length === 0 ? (
        <section className="mineral-group p-8 text-center text-[13px] text-[var(--ink-muted)]">
          Belum ada data harga. Ketuk Perbarui atau isi acuan manual di atas.
        </section>
      ) : (
        visibleSources.map((source) => {
          const sorted = [...grouped[source]].sort(
            (a, b) => (a.denominationG ?? 0) - (b.denominationG ?? 0),
          );
          const label =
            PRICE_SOURCE_LABELS[source as keyof typeof PRICE_SOURCE_LABELS] ??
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
                      <th className="px-4 py-2.5 font-medium">Berat</th>
                      <th className="px-2 py-2.5 text-right font-medium">
                        Jual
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
                          key={`${row.source}-${row.denominationG ?? "g"}`}
                          className={
                            idx < sorted.length - 1
                              ? "border-b border-[var(--sep)]"
                              : ""
                          }
                        >
                          <td className="tnum px-4 py-2.5 font-medium text-[var(--ink)]">
                            {row.denominationG === null
                              ? "1 g"
                              : formatGrams(row.denominationG)}
                          </td>
                          <td className="tnum px-2 py-2.5 text-right text-[var(--ink-secondary)]">
                            {row.sellPriceIdr === null
                              ? "-"
                              : formatIdr(row.sellPriceIdr)}
                          </td>
                          <td className="tnum px-2 py-2.5 text-right font-medium text-[var(--ink)]">
                            {formatIdr(row.buybackPriceIdr)}
                          </td>
                          <td className="tnum px-4 py-2.5 text-right text-[var(--ink-muted)]">
                            {spreadPct === null
                              ? "-"
                              : `${spreadPct.toFixed(1)}%`}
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
