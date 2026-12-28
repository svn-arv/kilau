import { useEffect, useMemo, useState } from "react";
import { LineChart, Lock, Sparkles, X } from "lucide-react";
import { formatGrams, formatIdr } from "../../shared/gold";
import type { PortfolioSummary, ValuationSettings } from "../../shared/portfolio";
import {
  computeVaultAnalytics,
  projectPortfolioScenario,
} from "../../shared/proInsights";
import type { FullAsset, PriceSnapshotRow } from "../lib/api";
import { useI18n } from "../lib/i18n";
import { getBrandLabels, getCategoryLabels } from "../lib/labels";

interface VaultAnalyticsModalProps {
  assets: FullAsset[];
  snapshots: PriceSnapshotRow[];
  summary: PortfolioSummary;
  settings: ValuationSettings;
  isPro: boolean;
  privacyBlur: string;
  onClose: () => void;
  onOpenProPaywall: (highlight?: string) => void;
}

const SCENARIO_PRESETS = [-10, 15, 30, 50];

export function VaultAnalyticsModal({
  assets,
  snapshots,
  summary,
  settings,
  isPro,
  privacyBlur,
  onClose,
  onOpenProPaywall,
}: VaultAnalyticsModalProps) {
  const { locale, pick } = useI18n();
  const brandLabels = getBrandLabels(locale);
  const categoryLabels = getCategoryLabels(locale);
  const [pctChange, setPctChange] = useState(20);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const analytics = useMemo(
    () => computeVaultAnalytics({ assets, snapshots, summary, settings }),
    [assets, snapshots, summary, settings],
  );

  const projection = useMemo(
    () =>
      projectPortfolioScenario({
        assets,
        snapshots,
        summary,
        settings,
        pctChange,
      }),
    [assets, snapshots, summary, settings, pctChange],
  );

  const isAlreadyProfitable =
    analytics.breakEvenDeltaPct !== null && analytics.breakEvenDeltaPct <= 0;

  return (
    <div
      className="animate-backdrop fixed inset-0 z-50 flex items-end justify-center bg-black/45 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="animate-sheet sheet-scroll flex max-h-[93dvh] w-full max-w-md flex-col overflow-hidden rounded-t-[26px] bg-[var(--ground)] shadow-2xl sm:rounded-[24px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="nav-glass shrink-0 border-b border-[var(--sep)] px-4 pb-3 pt-2.5">
          <div className="mx-auto mb-2.5 h-[5px] w-9 rounded-full bg-black/15 sm:hidden" />
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-[15px] font-semibold text-[var(--ink)]">
              <LineChart className="h-4 w-4 text-[var(--accent)]" />
              {pick("Analitik & Break-Even", "Analytics & Break-Even")}
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label={pick("Tutup", "Close")}
              className="ios-press flex h-8 w-8 items-center justify-center rounded-full bg-[var(--well)] text-[var(--ink-secondary)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="space-y-4 overflow-y-auto px-4 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] pt-4">
          {summary.activeCount === 0 ? (
            <div className="mineral-group p-6 text-center text-[13px] text-[var(--ink-muted)]">
              {pick(
                "Catat minimal satu aset emas aktif untuk melihat rata-rata modal, titik impas, dan simulasi harga.",
                "Add at least one active gold asset to view your average cost, break-even price, and price projections.",
              )}
            </div>
          ) : (
            <>
              {/* Free headline metric: Average Cost vs Today */}
              <div className="titanium-card rounded-[20px] p-4">
                <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#a3aaa7]">
                  {pick("Rata-Rata Modal / gram 24K (DCA)", "Avg. Cost / gram 24K (DCA)")}
                </p>
                <p
                  className={`tnum mt-1 text-[28px] font-semibold leading-none tracking-[-0.03em] text-[#f5f6f4] ${privacyBlur}`}
                >
                  {formatIdr(Math.round(analytics.avgCostPerPureGramIdr))}
                </p>
                <div className="mt-4 grid grid-cols-2 gap-3 border-t border-white/10 pt-3 text-[12px]">
                  <div>
                    <p className="text-[#98a09d]">
                      {pick("Buyback Efektif /g 24K", "Effective Buyback /g")}
                    </p>
                    <p className={`tnum mt-0.5 font-semibold text-[#eceeea] ${privacyBlur}`}>
                      {formatIdr(Math.round(analytics.effectiveBuybackPerPureGramIdr))}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#98a09d]">
                      {pick("Acuan 24K Hari Ini", "Today's 24K Ref")}
                    </p>
                    <p className={`tnum mt-0.5 font-semibold text-[var(--titanium-warm)] ${privacyBlur}`}>
                      {summary.ref24kBuybackIdr > 0
                        ? formatIdr(Math.round(summary.ref24kBuybackIdr))
                        : "—"}
                    </p>
                  </div>
                </div>
              </div>

              {/* Pro Analytics Section */}
              <div className="relative">
                <div
                  className={`space-y-4 ${
                    !isPro ? "pointer-events-none select-none blur-[5px]" : ""
                  }`}
                  aria-hidden={!isPro}
                >
                  {/* Break-Even & Spread Drag */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="mineral-group p-3.5">
                      <p className="text-[11px] text-[var(--ink-muted)]">
                        {pick("Titik Impas 24K/g", "24K Break-Even/g")}
                      </p>
                      <p className={`tnum mt-1 text-[16px] font-semibold text-[var(--ink)] ${privacyBlur}`}>
                        {analytics.breakEven24kIdr !== null
                          ? formatIdr(Math.round(analytics.breakEven24kIdr))
                          : "—"}
                      </p>
                      {analytics.breakEvenDeltaPct !== null && (
                        <p
                          className={`tnum mt-0.5 text-[11px] font-medium ${
                            isAlreadyProfitable
                              ? "text-[var(--malachite)]"
                              : "text-[var(--hematite)]"
                          }`}
                        >
                          {isAlreadyProfitable
                            ? pick(
                                `Sudah untung (${analytics.breakEvenDeltaPct.toFixed(1)}%)`,
                                `In profit (${analytics.breakEvenDeltaPct.toFixed(1)}%)`,
                              )
                              : pick(
                                  `Butuh +${analytics.breakEvenDeltaPct.toFixed(1)}% lagi`,
                                  `Needs +${analytics.breakEvenDeltaPct.toFixed(1)}%`,
                                )}
                        </p>
                      )}
                    </div>

                    <div className="mineral-group p-3.5">
                      <p className="text-[11px] text-[var(--ink-muted)]">
                        {pick("Potongan & Spread", "Haircut & Spread Drag")}
                      </p>
                      <p className={`tnum mt-1 text-[16px] font-semibold text-[var(--ink)] ${privacyBlur}`}>
                        {formatIdr(Math.round(analytics.spreadDragIdr))}
                      </p>
                      <p className="tnum mt-0.5 text-[11px] text-[var(--ink-muted)]">
                        {analytics.spreadDragPct.toFixed(1)}%{" "}
                        {pick("dari nilai lebur 24K", "of 24K melt value")}
                      </p>
                    </div>
                  </div>

                  {/* What-If Simulator */}
                  <div className="mineral-group space-y-3 p-4">
                    <div className="flex items-baseline justify-between">
                      <p className="text-[14px] font-semibold text-[var(--ink)]">
                        {pick("Simulasi What-If Harga Emas", "What-If Price Simulator")}
                      </p>
                      <span className="tnum rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 text-[12px] font-semibold text-[var(--accent)]">
                        {pctChange >= 0 ? "+" : ""}
                        {pctChange}%
                      </span>
                    </div>

                    <input
                      type="range"
                      min={-20}
                      max={100}
                      step={5}
                      value={pctChange}
                      onChange={(e) => setPctChange(Number(e.target.value))}
                      aria-label={pick("Perubahan harga emas persen", "Gold price change percent")}
                      className="w-full accent-[var(--accent)]"
                    />

                    <div className="flex gap-1.5">
                      {SCENARIO_PRESETS.map((val) => (
                        <button
                          key={val}
                          type="button"
                          onClick={() => setPctChange(val)}
                          className={`ios-press tnum flex-1 rounded-full py-1 text-[11px] font-medium ${
                            pctChange === val
                              ? "bg-[var(--basalt)] text-[#f5f6f4]"
                              : "bg-[var(--well)] text-[var(--ink-secondary)]"
                          }`}
                        >
                          {val >= 0 ? "+" : ""}
                          {val}%
                        </button>
                      ))}
                    </div>

                    <div className="rounded-xl bg-[var(--surface-subtle)] p-3">
                      <div className="flex items-center justify-between text-[12px] text-[var(--ink-muted)]">
                        <span>{pick("Proyeksi Nilai Brankas", "Projected Vault Value")}</span>
                        <span className="tnum">
                          {formatIdr(Math.round(projection.projectedRef24kIdr))}/g
                        </span>
                      </div>
                      <p className={`tnum mt-1 text-[22px] font-semibold tracking-[-0.02em] text-[var(--ink)] ${privacyBlur}`}>
                        {formatIdr(Math.round(projection.projectedBuybackIdr))}
                      </p>
                      <p
                        className={`tnum mt-0.5 text-[12px] font-medium ${privacyBlur} ${
                          projection.projectedPnlIdr >= 0
                            ? "text-[var(--malachite)]"
                            : "text-[var(--hematite)]"
                        }`}
                      >
                        {projection.projectedPnlIdr >= 0 ? "+" : ""}
                        {formatIdr(Math.round(projection.projectedPnlIdr))} (
                        {projection.projectedPnlPct.toFixed(1)}%)
                      </p>
                    </div>
                  </div>

                  {/* Brand / Category ROI Breakdown */}
                  {analytics.brandBreakdown.length > 0 && (
                    <div className="mineral-group space-y-3 p-4">
                      <p className="text-[14px] font-semibold text-[var(--ink)]">
                        {pick("Performa per Merek & Kategori", "Performance by Brand & Type")}
                      </p>
                      <div className="space-y-3">
                        {analytics.brandBreakdown.map((row) => {
                          const title =
                            row.category === "perhiasan"
                              ? categoryLabels.perhiasan
                              : row.brand
                                ? brandLabels[row.brand]
                                : brandLabels.other;
                          return (
                            <div key={row.key} className="space-y-1">
                              <div className="flex items-center justify-between text-[13px]">
                                <span className="font-medium text-[var(--ink)]">
                                  {title}{" "}
                                  <span className="tnum text-[11px] text-[var(--ink-muted)]">
                                    ({formatGrams(row.pureGrams)})
                                  </span>
                                </span>
                                <span
                                  className={`tnum font-semibold ${privacyBlur} ${
                                    row.pnlIdr >= 0
                                      ? "text-[var(--malachite)]"
                                      : "text-[var(--hematite)]"
                                  }`}
                                >
                                  {row.pnlPct >= 0 ? "+" : ""}
                                  {row.pnlPct.toFixed(1)}%
                                </span>
                              </div>
                              <div className="h-[6px] overflow-hidden rounded-full bg-[var(--well)]">
                                <div
                                  className="h-full rounded-full bg-[var(--slate-mineral)]"
                                  style={{ width: `${Math.min(100, row.sharePct)}%` }}
                                />
                              </div>
                              <div className="tnum flex justify-between text-[11px] text-[var(--ink-muted)]">
                                <span>
                                  {row.sharePct.toFixed(0)}% {pick("portofolio", "of vault")}
                                </span>
                                <span className={privacyBlur}>
                                  {formatIdr(Math.round(row.buybackIdr))}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {!isPro && (
                  <div className="absolute inset-0 flex items-center justify-center p-4">
                    <div className="mineral-group w-full max-w-xs space-y-2.5 p-5 text-center shadow-lg">
                      <span className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
                        <Lock className="h-5 w-5" />
                      </span>
                      <p className="text-[15px] font-semibold text-[var(--ink)]">
                        {pick(
                          "Buka Break-Even & Simulasi What-If",
                          "Unlock Break-Even & What-If Simulator",
                        )}
                      </p>
                      <p className="text-[12px] leading-relaxed text-[var(--ink-muted)]">
                        {pick(
                          "Ketahui harga impas bersih setelah potongan toko, total spread tersembunyi, dan proyeksi nilai saat harga emas bergerak.",
                          "See your true net break-even price after shop cuts, hidden spread drag, and live gold-price projections.",
                        )}
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenProPaywall(
                            pick("Analitik Break-Even & What-If", "Break-Even & What-If Analytics"),
                          );
                        }}
                        className="btn-primary flex w-full items-center justify-center gap-1.5 text-[14px]"
                      >
                        <Sparkles className="h-4 w-4 text-[var(--titanium-warm)]" />
                        {pick("Buka dengan Karatku Pro", "Unlock with Karatku Pro")}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
