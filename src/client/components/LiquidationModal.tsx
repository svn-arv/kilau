import { useEffect, useMemo, useState } from "react";
import { Calculator, Lock, ShieldCheck, Sparkles, X } from "lucide-react";
import { formatGrams, formatIdr } from "../../shared/gold";
import type { ValuationSettings } from "../../shared/portfolio";
import {
  optimizeLiquidation,
  type LiquidationStrategy,
} from "../../shared/proInsights";
import type { FullAsset, PriceSnapshotRow } from "../lib/api";
import { useI18n } from "../lib/i18n";
import { getBrandLabels, getCategoryLabels } from "../lib/labels";
import { CurrencyInput } from "./FormattedInputs";

interface LiquidationModalProps {
  assets: FullAsset[];
  snapshots: PriceSnapshotRow[];
  ref24kBuybackIdr: number;
  settings: ValuationSettings;
  isPro: boolean;
  privacyBlur: string;
  onClose: () => void;
  onOpenProPaywall: (highlight?: string) => void;
}

const PRESET_AMOUNTS = [
  { value: 5_000_000, id: "5 jt", en: "5M" },
  { value: 10_000_000, id: "10 jt", en: "10M" },
  { value: 25_000_000, id: "25 jt", en: "25M" },
  { value: 50_000_000, id: "50 jt", en: "50M" },
] as const;

export function LiquidationModal({
  assets,
  snapshots,
  ref24kBuybackIdr,
  settings,
  isPro,
  privacyBlur,
  onClose,
  onOpenProPaywall,
}: LiquidationModalProps) {
  const { locale, pick } = useI18n();
  const brandLabels = getBrandLabels(locale);
  const categoryLabels = getCategoryLabels(locale);

  const ownedTotalEstimate = useMemo(() => {
    const plan = optimizeLiquidation({
      assets,
      targetIdr: 0,
      strategy: "min_loss",
      snapshots,
      ref24kBuybackIdr,
      settings,
    });
    return plan.totalSellableIdr;
  }, [assets, snapshots, ref24kBuybackIdr, settings]);

  const [targetIdr, setTargetIdr] = useState<number | null>(() => {
    if (ownedTotalEstimate <= 0) return 10_000_000;
    const halfRounded = Math.round(ownedTotalEstimate / 2 / 500_000) * 500_000;
    return Math.min(10_000_000, Math.max(1_000_000, halfRounded));
  });
  const [strategy, setStrategy] = useState<LiquidationStrategy>("min_loss");

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const plan = useMemo(
    () =>
      optimizeLiquidation({
        assets,
        targetIdr: targetIdr ?? 0,
        strategy,
        snapshots,
        ref24kBuybackIdr,
        settings,
      }),
    [assets, targetIdr, strategy, snapshots, ref24kBuybackIdr, settings],
  );

  const STRATEGIES: { key: LiquidationStrategy; label: string }[] = [
    { key: "min_loss", label: pick("Minim Potongan", "Min Haircut") },
    { key: "max_profit", label: pick("Cuan Maks.", "Max Profit") },
    { key: "keep_bars", label: pick("Simpan LM", "Keep Bars") },
  ];

  const handleUnlock = () => {
    onClose();
    const highlight =
      plan.savedHaircutIdr > 0
        ? pick(
            `Hemat potongan hingga ${formatIdr(plan.savedHaircutIdr)}`,
            `Save up to ${formatIdr(plan.savedHaircutIdr)} in buyback cuts`,
          )
        : pick("Simulasi Jual & Strategi Cairkan", "Cash-Out Optimizer");
    onOpenProPaywall(highlight);
  };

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
              <Calculator className="h-4 w-4 text-[var(--accent)]" />
              {pick("Simulasi Jual Emas", "Cash-Out Optimizer")}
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
          <div className="mineral-group space-y-3 p-4">
            <div>
              <label
                htmlFor="liquidation-target"
                className="group-label mb-1 block px-0.5"
              >
                {pick("Butuh Dana Berapa? (Rp)", "Target Cash Needed (Rp)")}
              </label>
              <CurrencyInput
                id="liquidation-target"
                allowEmpty
                value={targetIdr}
                onChange={setTargetIdr}
                placeholder="10.000.000"
              />
            </div>

            <div className="no-scrollbar flex gap-1.5 overflow-x-auto">
              {PRESET_AMOUNTS.map((preset) => (
                <button
                  key={preset.value}
                  type="button"
                  onClick={() => setTargetIdr(preset.value)}
                  className={`ios-press tnum whitespace-nowrap rounded-full px-3 py-1 text-[12px] font-medium ${
                    targetIdr === preset.value
                      ? "bg-[var(--accent)] text-white"
                      : "bg-[var(--well)] text-[var(--ink-secondary)]"
                  }`}
                >
                  {pick(preset.id, preset.en)}
                </button>
              ))}
            </div>

            <div>
              <p className="group-label mb-1.5 px-0.5">
                {pick("Strategi Pemilihan", "Selection Strategy")}
              </p>
              <div className="segmented-track grid-cols-3">
                {STRATEGIES.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    data-active={strategy === item.key}
                    onClick={() => setStrategy(item.key)}
                    className="segmented-item"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              <p className="mt-1.5 px-0.5 text-[11px] text-[var(--ink-muted)]">
                {strategy === "min_loss"
                  ? pick(
                      "Memprioritaskan keping dengan potongan/spread terkecil.",
                      "Prioritizes pieces with the lowest buyback haircut & spread.",
                    )
                  : strategy === "max_profit"
                    ? pick(
                        "Mengutamakan aset dengan realisasi keuntungan tertinggi.",
                        "Prioritizes items with the highest realized profit.",
                      )
                    : pick(
                        "Menjaga batangan 24K (LM) dan mencairkan perhiasan lebih dulu.",
                        "Preserves 24K gold bars and liquidates jewelry first.",
                      )}
              </p>
            </div>
          </div>

          {plan.sellableCount === 0 ? (
            <div className="mineral-group p-6 text-center text-[13px] text-[var(--ink-muted)]">
              {pick(
                "Tambahkan minimal satu aset berstatus Dimiliki untuk menjalankan simulasi jual.",
                "Add at least one Owned asset to run the cash-out simulator.",
              )}
            </div>
          ) : (
            <>
              {/* Live Headline Result (always visible to nudge value) */}
              <div className="titanium-card rounded-[20px] p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#a3aaa7]">
                      {pick("Rekomendasi Pencairan", "Recommended Cash-Out")}
                    </p>
                    <p
                      className={`tnum mt-1 text-[26px] font-semibold leading-none tracking-[-0.03em] text-[#f5f6f4] ${privacyBlur}`}
                    >
                      {formatIdr(Math.round(plan.totalBuybackIdr))}
                    </p>
                  </div>
                  <span className="tnum rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-[var(--titanium-warm)]">
                    {plan.selected.length}{" "}
                    {pick("item", plan.selected.length === 1 ? "item" : "items")}
                  </span>
                </div>

                {plan.savedHaircutIdr > 0 && (
                  <div className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[var(--malachite-bg)] px-2.5 py-1 text-[11px] font-semibold text-[var(--malachite)]">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    {pick(
                      `Hemat potongan hingga ${formatIdr(plan.savedHaircutIdr)}`,
                      `Save up to ${formatIdr(plan.savedHaircutIdr)} in haircuts`,
                    )}
                  </div>
                )}

                <div className="mt-4 grid grid-cols-2 gap-3 border-t border-white/10 pt-3 text-[12px]">
                  <div>
                    <p className="text-[#98a09d]">
                      {pick("Potongan dari 24K", "Haircut vs 24K Melt")}
                    </p>
                    <p
                      className={`tnum mt-0.5 font-semibold text-[#eceeea] ${privacyBlur}`}
                    >
                      {formatIdr(Math.round(plan.totalHaircutLossIdr))}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#98a09d]">
                      {pick("Est. Untung/Rugi", "Est. Realized P&L")}
                    </p>
                    <p
                      className={`tnum mt-0.5 font-semibold ${privacyBlur} ${
                        plan.totalRealizedPnlIdr >= 0
                          ? "text-[var(--malachite-dark)]"
                          : "text-[var(--hematite-dark)]"
                      }`}
                    >
                      {plan.totalRealizedPnlIdr >= 0 ? "+" : ""}
                      {formatIdr(Math.round(plan.totalRealizedPnlIdr))}
                    </p>
                  </div>
                </div>

                {plan.shortfallIdr > 0 ? (
                  <p className="mt-3 rounded-xl bg-white/10 px-3 py-2 text-[11px] text-[#f3d6c8]">
                    {pick(
                      `Seluruh aset dimiliki masih kurang ${formatIdr(Math.round(plan.shortfallIdr))} dari target.`,
                      `All owned assets combined fall ${formatIdr(Math.round(plan.shortfallIdr))} short of your target.`,
                    )}
                  </p>
                ) : (
                  plan.oversellIdr > 0 && (
                    <p className="mt-2.5 text-[11px] text-[#aba3a5]">
                      {pick(
                        `Kelebihan cair sekitar ${formatIdr(Math.round(plan.oversellIdr))} di atas target.`,
                        `Approximately ${formatIdr(Math.round(plan.oversellIdr))} above your target.`,
                      )}
                    </p>
                  )
                )}
              </div>

              {/* Actionable Item List (Pro unlocked vs Free blurred preview) */}
              {isPro ? (
                <div className="mineral-group overflow-hidden">
                  <p className="border-b border-[var(--sep)] px-4 py-2.5 text-[12px] font-semibold text-[var(--ink-secondary)]">
                    {pick("Aset yang Disarankan Dijual", "Suggested Items to Sell")}
                  </p>
                  <ul className="divide-y divide-[var(--sep)]">
                    {plan.selected.map((item) => {
                      const sub =
                        item.asset.category === "logam_mulia" &&
                        item.asset.details.brand
                          ? brandLabels[item.asset.details.brand]
                          : categoryLabels[item.asset.category];
                      return (
                        <li
                          key={item.asset.id}
                          className="flex items-center justify-between gap-3 px-4 py-3"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-[14px] font-medium text-[var(--ink)]">
                              {item.asset.name}
                            </p>
                            <p className="tnum mt-0.5 text-[11px] text-[var(--ink-muted)]">
                              {sub} · {formatGrams(item.asset.details.netGoldWeightG)} ·{" "}
                              {pick("Pot.", "Cut")} {item.haircutPct.toFixed(1)}%
                            </p>
                          </div>
                          <div className="shrink-0 text-right">
                            <p
                              className={`tnum text-[14px] font-semibold text-[var(--ink)] ${privacyBlur}`}
                            >
                              {formatIdr(Math.round(item.buybackIdr))}
                            </p>
                            <p
                              className={`tnum text-[11px] font-medium ${privacyBlur} ${
                                item.realizedPnlIdr >= 0
                                  ? "text-[var(--malachite)]"
                                  : "text-[var(--hematite)]"
                              }`}
                            >
                              {item.realizedPnlIdr >= 0 ? "+" : ""}
                              {formatIdr(Math.round(item.realizedPnlIdr))}
                            </p>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ) : (
                <div className="relative overflow-hidden rounded-[18px] border border-[var(--sep)] bg-[var(--surface)]">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none select-none divide-y divide-[var(--sep)] blur-[5px]"
                  >
                    {plan.selected.slice(0, 3).map((item, idx) => (
                      <div
                        key={item.asset.id}
                        className="flex items-center justify-between px-4 py-3.5"
                      >
                        <div>
                          <p className="text-[14px] font-medium text-[var(--ink)]">
                            {idx === 0
                              ? pick("Keping Emas Pilihan #1", "Optimal Gold Piece #1")
                              : pick(`Aset Rekomendasi #${idx + 1}`, `Recommended Piece #${idx + 1}`)}
                          </p>
                          <p className="text-[11px] text-[var(--ink-muted)]">
                            {formatGrams(item.asset.details.netGoldWeightG)} · {pick("Pot.", "Cut")} {item.haircutPct.toFixed(1)}%
                          </p>
                        </div>
                        <p className="tnum text-[14px] font-semibold text-[var(--ink)]">
                          {formatIdr(Math.round(item.buybackIdr))}
                        </p>
                      </div>
                    ))}
                  </div>

                  <div className="absolute inset-0 flex flex-col items-center justify-center bg-[var(--surface)]/75 px-5 text-center backdrop-blur-[2px]">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
                      <Lock className="h-4 w-4" />
                    </span>
                    <p className="mt-2 text-[14px] font-semibold text-[var(--ink)]">
                      {pick(
                        "Lihat daftar aset paling hemat untuk dijual",
                        "Reveal the lowest-cost items to sell",
                      )}
                    </p>
                    <p className="mt-0.5 text-[12px] text-[var(--ink-muted)]">
                      {plan.savedHaircutIdr > 0
                        ? pick(
                            `Hindari salah pilih barang & hemat hingga ${formatIdr(plan.savedHaircutIdr)}.`,
                            `Avoid unnecessary haircuts and save up to ${formatIdr(plan.savedHaircutIdr)}.`,
                          )
                        : pick(
                            "Buka rincian per item dengan Karatku Pro.",
                            "Unlock the item-by-item plan with Karatku Pro.",
                          )}
                    </p>
                    <button
                      type="button"
                      onClick={handleUnlock}
                      className="btn-primary mt-3 inline-flex items-center gap-1.5 px-4 text-[13px]"
                    >
                      <Sparkles className="h-3.5 w-3.5 text-[var(--titanium-warm)]" />
                      {pick("Buka dengan Karatku Pro", "Unlock with Karatku Pro")}
                    </button>
                  </div>
                </div>
              )}

              <p className="px-2 text-center text-[11px] text-[var(--ink-muted)]">
                {pick(
                  "Aset berstatus Digadai otomatis dikecualikan. Estimasi bersifat simulasi dan dapat berbeda di toko.",
                  "Pawned items are excluded automatically. Estimates are simulations and may vary at the shop.",
                )}
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
