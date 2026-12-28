import { useState } from "react";
import { AlertCircle, CheckCircle2, Plus, Send } from "lucide-react";
import {
  calculateJewelryValuation,
  calculateLmValuation,
  calculatePureGoldGrams,
  formatGrams,
  formatIdr,
} from "../../shared/gold";
import type { ValuationSettings } from "../../shared/portfolio";
import type { PriceSnapshotRow } from "../lib/api";
import { LanguageTogglePill, useI18n } from "../lib/i18n";
import {
  getBrandLabels,
  getCategoryLabels,
  getGoldColorLabels,
  getJewelryTypeLabels,
} from "../lib/labels";
import type { HandoffAssetPayload } from "../lib/shareGold";
import { BrandSeal } from "./BrandSeal";

interface HandoffReceiveScreenProps {
  payload: HandoffAssetPayload | null;
  snapshots: PriceSnapshotRow[];
  ref24kBuybackIdr: number;
  settings: ValuationSettings;
  onImportAsset: (payload: HandoffAssetPayload) => Promise<void>;
  onOpenVault: () => void;
}

export function HandoffReceiveScreen({
  payload,
  snapshots,
  ref24kBuybackIdr,
  settings,
  onImportAsset,
  onOpenVault,
}: HandoffReceiveScreenProps) {
  const { locale, pick } = useI18n();
  const brandLabels = getBrandLabels(locale);
  const categoryLabels = getCategoryLabels(locale);
  const goldColorLabels = getGoldColorLabels(locale);
  const jewelryTypeLabels = getJewelryTypeLabels(locale);

  const [importing, setImporting] = useState(false);
  const [imported, setImported] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!payload) {
    return (
      <div className="flex min-h-[100dvh] flex-col items-center justify-center px-5">
        <div className="mb-4">
          <LanguageTogglePill />
        </div>
        <div className="animate-view mineral-group w-full max-w-sm space-y-4 p-6 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--hematite-bg)] text-[var(--hematite)]">
            <AlertCircle className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-[18px] font-semibold text-[var(--ink)]">
              {pick(
                "Tautan serah terima tidak valid",
                "Invalid handoff link",
              )}
            </h1>
            <p className="mt-1 text-[13px] text-[var(--ink-muted)]">
              {pick(
                "Tautan catatan emas tidak lengkap atau rusak. Minta pengirim mengirim ulang tautan dari Karatku.",
                "This gold record link is incomplete or corrupted. Ask the sender to share it again from Karatku.",
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenVault}
            className="btn-primary w-full text-[15px]"
          >
            {pick("Buka Karatku", "Open Karatku")}
          </button>
        </div>
      </div>
    );
  }

  const { asset } = payload;
  const pureGrams = calculatePureGoldGrams(asset.netGoldWeightG, asset.purityPct);

  const estimatedBuybackIdr =
    asset.category === "logam_mulia"
      ? (asset.brand
          ? calculateLmValuation({
              brand: asset.brand,
              netGoldWeightG: asset.netGoldWeightG,
              snapshots,
            })?.buybackValueIdr
          : null) ?? pureGrams * ref24kBuybackIdr
      : calculateJewelryValuation({
          grossWeightG: asset.grossWeightG,
          netGoldWeightG: asset.netGoldWeightG,
          purityPct: asset.purityPct,
          ref24kBuybackIdr,
          hasReceipt: asset.hasReceipt,
          buybackBasis: "market",
          purchasePriceIdr: asset.purchasePriceIdr,
          defaultReceiptCutPct: settings.defaultJewelryCutPct,
          defaultReceiptCutIdr: settings.defaultJewelryCutIdr,
          defaultNoReceiptCutPct: settings.defaultNoReceiptCutPct,
          defaultNoReceiptCutIdr: settings.defaultNoReceiptCutIdr,
        }).estimatedBuybackIdr;

  async function handleImport() {
    if (!payload || importing || imported) return;
    setImporting(true);
    setError(null);
    try {
      await onImportAsset(payload);
      setImported(true);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : pick(
              "Gagal menyimpan aset ke brankas Anda.",
              "Failed to save asset to your vault.",
            ),
      );
    } finally {
      setImporting(false);
    }
  }

  return (
    <div className="flex min-h-[100dvh] flex-col justify-between px-5 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] pt-[calc(env(safe-area-inset-top)+1.5rem)]">
      <div className="mx-auto flex w-full max-w-sm justify-end">
        <LanguageTogglePill />
      </div>

      <div className="animate-view mx-auto flex w-full max-w-sm flex-1 flex-col justify-center space-y-4">
        <div className="flex flex-col items-center text-center">
          <BrandSeal size="md" />
          <p className="mt-2.5 inline-flex items-center gap-1.5 text-[12px] font-medium uppercase tracking-[0.08em] text-[var(--accent)]">
            <Send className="h-3.5 w-3.5" />
            {pick("Serah Terima Catatan Emas", "Gold Record Handoff")}
          </p>
        </div>

        <div className="mineral-group space-y-4 p-5">
          <div>
            {payload.recipientName && (
              <p className="text-[12px] text-[var(--ink-muted)]">
                {pick("Untuk", "For")}{" "}
                <strong className="font-medium text-[var(--ink)]">
                  {payload.recipientName}
                </strong>
                {payload.senderName
                  ? pick(` · dari ${payload.senderName}`, ` · from ${payload.senderName}`)
                  : ""}
              </p>
            )}
            <h1 className="mt-1 text-[22px] font-semibold leading-snug tracking-[-0.02em] text-[var(--ink)]">
              {asset.name}
            </h1>
            <p className="mt-0.5 text-[13px] text-[var(--ink-muted)]">
              {categoryLabels[asset.category]}
              {asset.brand ? ` · ${brandLabels[asset.brand]}` : ""}
              {asset.jewelryType ? ` · ${jewelryTypeLabels[asset.jewelryType]}` : ""}
              {asset.goldColor ? ` · ${goldColorLabels[asset.goldColor]}` : ""}
            </p>
          </div>

          <div className="rounded-2xl bg-[var(--surface-subtle)] p-3.5">
            <p className="text-[11px] uppercase tracking-[0.06em] text-[var(--ink-muted)]">
              {pick("Estimasi Buyback Hari Ini", "Estimated Buyback Today")}
            </p>
            <p className="tnum mt-1 text-[24px] font-semibold tracking-[-0.025em] text-[var(--ink)]">
              {estimatedBuybackIdr > 0
                ? formatIdr(Math.round(estimatedBuybackIdr))
                : pick("Memuat harga...", "Loading price...")}
            </p>
          </div>

          <dl className="divide-y divide-[var(--sep)] text-[13px]">
            <div className="flex justify-between py-2">
              <dt className="text-[var(--ink-muted)]">
                {pick("Berat Bersih / 24K", "Net Weight / 24K")}
              </dt>
              <dd className="tnum font-medium text-[var(--ink)]">
                {formatGrams(asset.netGoldWeightG)} ({formatGrams(pureGrams)})
              </dd>
            </div>
            <div className="flex justify-between py-2">
              <dt className="text-[var(--ink-muted)]">
                {pick("Kadar", "Purity")}
              </dt>
              <dd className="tnum font-medium text-[var(--ink)]">
                {asset.karatLabel ?? `${asset.purityPct}%`} ({asset.purityPct}%)
              </dd>
            </div>
            {asset.serialNumber && (
              <div className="flex justify-between py-2">
                <dt className="text-[var(--ink-muted)]">
                  {pick("Nomor Seri", "Serial Number")}
                </dt>
                <dd className="font-mono-code font-medium text-[var(--ink)]">
                  {asset.serialNumber}
                </dd>
              </div>
            )}
            {asset.sellerName && (
              <div className="flex justify-between py-2">
                <dt className="text-[var(--ink-muted)]">
                  {pick("Toko / Penjual", "Shop / Seller")}
                </dt>
                <dd className="font-medium text-[var(--ink)]">
                  {asset.sellerName}
                </dd>
              </div>
            )}
            {asset.purchasePriceIdr > 0 && (
              <div className="flex justify-between py-2">
                <dt className="text-[var(--ink-muted)]">
                  {pick("Harga Beli", "Purchase Price")}
                </dt>
                <dd className="tnum font-medium text-[var(--ink)]">
                  {formatIdr(asset.purchasePriceIdr)}
                </dd>
              </div>
            )}
            <div className="flex justify-between py-2">
              <dt className="text-[var(--ink-muted)]">
                {pick("Tanggal Perolehan", "Acquired Date")}
              </dt>
              <dd className="tnum font-medium text-[var(--ink)]">
                {asset.acquiredAt}
              </dd>
            </div>
          </dl>

          {payload.note && (
            <p className="rounded-xl bg-[var(--accent-soft)] px-3.5 py-2.5 text-[13px] text-[var(--ink-secondary)]">
              &ldquo;{payload.note}&rdquo;
            </p>
          )}

          {imported ? (
            <div className="animate-step space-y-3 text-center">
              <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-2xl bg-[var(--malachite-bg)] text-[var(--malachite)]">
                <CheckCircle2 className="h-5 w-5" />
              </div>
              <p className="text-[14px] font-medium text-[var(--ink)]">
                {pick(
                  "Catatan aset berhasil ditambahkan ke brankas Anda!",
                  "Asset record saved to your vault!",
                )}
              </p>
              <button
                type="button"
                onClick={onOpenVault}
                className="btn-primary w-full text-[15px]"
              >
                {pick("Buka Brankas Saya", "Open My Vault")}
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              <button
                type="button"
                disabled={importing}
                onClick={() => void handleImport()}
                className="btn-primary flex w-full items-center justify-center gap-2 text-[15px]"
              >
                <Plus className="h-4 w-4" />
                {importing
                  ? pick("Menyimpan...", "Saving...")
                  : pick(
                      "Terima & Catat ke Brankas Saya",
                      "Accept & Save to My Vault",
                    )}
              </button>
              <button
                type="button"
                onClick={onOpenVault}
                className="btn-secondary w-full text-[14px]"
              >
                {pick(
                  "Buka Brankas Tanpa Menyimpan",
                  "Open Vault Without Saving",
                )}
              </button>
            </div>
          )}

          {error && (
            <p className="rounded-xl bg-[var(--hematite-bg)] px-3 py-2 text-[12px] text-[var(--hematite)]">
              {error}
            </p>
          )}
        </div>
      </div>

      <footer className="mt-6 text-center text-[11px] text-[var(--ink-tertiary)]">
        {pick(
          "Serah terima catatan non-kustodial · pastikan emas fisik & surat aslinya juga diterima · karatku.my.id",
          "Non-custodial record handoff · verify physical gold & original receipt in person · karatku.my.id",
        )}
      </footer>
    </div>
  );
}
