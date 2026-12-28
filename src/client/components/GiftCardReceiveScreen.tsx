import { useState } from "react";
import { AlertCircle, CheckCircle2, Gift, Plus, Sparkles } from "lucide-react";
import {
  calculateLmValuation,
  formatGrams,
  formatIdr,
} from "../../shared/gold";
import type { PriceSnapshotRow } from "../lib/api";
import { LanguageTogglePill, useI18n } from "../lib/i18n";
import { getBrandLabels } from "../lib/labels";
import {
  getGiftDeliveryLabels,
  getGiftOccasionLabels,
  type GiftCardPayload,
} from "../lib/shareGold";
import { BrandSeal } from "./BrandSeal";

interface GiftCardReceiveScreenProps {
  card: GiftCardPayload | null;
  snapshots: PriceSnapshotRow[];
  ref24kBuybackIdr: number;
  onSaveToVault: (card: GiftCardPayload) => Promise<void>;
  onCreateOwn: () => void;
  onOpenVault: () => void;
}

export function GiftCardReceiveScreen({
  card,
  snapshots,
  ref24kBuybackIdr,
  onSaveToVault,
  onCreateOwn,
  onOpenVault,
}: GiftCardReceiveScreenProps) {
  const { locale, pick } = useI18n();
  const brandLabels = getBrandLabels(locale);
  const occasionLabels = getGiftOccasionLabels(locale);
  const deliveryLabels = getGiftDeliveryLabels(locale);

  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!card) {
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
              {pick("Kartu kado tidak valid", "Invalid gift card link")}
            </h1>
            <p className="mt-1 text-[13px] text-[var(--ink-muted)]">
              {pick(
                "Tautan kartu emas tidak lengkap atau rusak. Minta pengirim untuk mengirim ulang tautan.",
                "This gold card link is incomplete or corrupted. Ask the sender to share it again.",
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

  const brandLabel = brandLabels[card.brand] ?? card.brand;
  const liveLm = calculateLmValuation({
    brand: card.brand,
    netGoldWeightG: card.grams,
    snapshots,
  });
  const liveBuybackIdr =
    liveLm?.buybackValueIdr ??
    (ref24kBuybackIdr > 0 ? card.grams * ref24kBuybackIdr : 0);

  async function handleSave() {
    if (!card || saving || saved) return;
    setSaving(true);
    setError(null);
    try {
      await onSaveToVault(card);
      setSaved(true);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : pick(
              "Gagal menyimpan ke brankas Karatku.",
              "Failed to save to your Karatku vault.",
            ),
      );
    } finally {
      setSaving(false);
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
          <p className="mt-2.5 text-[12px] font-medium uppercase tracking-[0.08em] text-[var(--accent)]">
            {pick("Kartu Kado Emas · Karatku", "Gold Gift Card · Karatku")}
          </p>
        </div>

        {/* Luxury Metallic Gift Card */}
        <div className="titanium-card rounded-[24px] p-6">
          <div className="relative">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-semibold text-[var(--titanium-warm)]">
                <Gift className="h-3.5 w-3.5" />
                {occasionLabels[card.occasion]}
              </span>
              <span className="font-mono-code text-[11px] text-[#aba3a5]">
                {card.createdDate}
              </span>
            </div>

            <div className="mt-5">
              {card.recipientName && (
                <p className="text-[13px] text-[#aba3a5]">
                  {pick("Untuk", "For")}{" "}
                  <strong className="font-medium text-[#f5f6f4]">
                    {card.recipientName}
                  </strong>
                </p>
              )}
              <h1 className="tnum mt-1 text-[32px] font-semibold leading-tight tracking-[-0.03em] text-[#f5f6f4]">
                {formatGrams(card.grams)} {brandLabel}
              </h1>
              <p className="mt-1 text-[12px] text-[#c9c3c5]">
                {deliveryLabels[card.delivery]}
              </p>
            </div>

            {card.message && (
              <blockquote className="mt-4 rounded-2xl bg-white/[0.07] px-4 py-3 text-[13px] italic leading-relaxed text-[#f1ecec]">
                &ldquo;{card.message}&rdquo;
              </blockquote>
            )}

            <div className="mt-5 grid grid-cols-2 gap-3 border-t border-white/10 pt-4">
              <div>
                <p className="text-[10px] uppercase tracking-[0.06em] text-[#aba3a5]">
                  {pick("Nilai Saat Diberikan", "Value When Gifted")}
                </p>
                <p className="tnum mt-0.5 text-[15px] font-semibold text-[#f5f6f4]">
                  {card.snapshotIdr > 0 ? formatIdr(card.snapshotIdr) : "—"}
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-[0.06em] text-[#aba3a5]">
                  {pick("Est. Buyback Hari Ini", "Est. Buyback Today")}
                </p>
                <p className="tnum mt-0.5 text-[15px] font-semibold text-[var(--titanium-warm)]">
                  {liveBuybackIdr > 0
                    ? formatIdr(Math.round(liveBuybackIdr))
                    : pick("Memuat...", "Loading...")}
                </p>
              </div>
            </div>

            {card.senderName && (
              <p className="mt-4 text-right text-[12px] text-[#aba3a5]">
                {pick("Dengan hangat,", "Warmly,")}{" "}
                <span className="font-medium text-[#f5f6f4]">
                  {card.senderName}
                </span>
              </p>
            )}
          </div>
        </div>

        {/* Action card */}
        <div className="mineral-group space-y-2.5 p-4">
          {saved ? (
            <div className="animate-step space-y-3 text-center">
              <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-2xl bg-[var(--malachite-bg)] text-[var(--malachite)]">
                <CheckCircle2 className="h-5 w-5" />
              </div>
              <p className="text-[14px] font-medium text-[var(--ink)]">
                {pick(
                  "Tercatat di brankas Karatku Anda!",
                  "Saved to your Karatku vault!",
                )}
              </p>
              <button
                type="button"
                onClick={onOpenVault}
                className="btn-primary w-full text-[15px]"
              >
                {pick("Lihat di Brankas", "View in Vault")}
              </button>
            </div>
          ) : (
            <>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSave()}
                className="btn-primary flex w-full items-center justify-center gap-2 text-[15px]"
              >
                <Plus className="h-4 w-4" />
                {saving
                  ? pick("Menyimpan...", "Saving...")
                  : pick("Simpan ke Brankas Karatku", "Save to Karatku Vault")}
              </button>
              <p className="text-center text-[11px] text-[var(--ink-muted)]">
                {pick(
                  "Langsung tercatat di perangkat Anda tanpa wajib membuat akun.",
                  "Saved locally on your device with no account required.",
                )}
              </p>
            </>
          )}

          {error && (
            <p className="rounded-xl bg-[var(--hematite-bg)] px-3 py-2 text-[12px] text-[var(--hematite)]">
              {error}
            </p>
          )}

          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={onCreateOwn}
              className="btn-tinted flex items-center justify-center gap-1.5 text-[13px]"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {pick("Buat Kartu Sendiri", "Create Your Own")}
            </button>
            <button
              type="button"
              onClick={onOpenVault}
              className="btn-secondary text-[13px]"
            >
              {pick("Buka Brankas", "Open Vault")}
            </button>
          </div>
        </div>
      </div>

      <footer className="mt-6 text-center text-[11px] text-[var(--ink-tertiary)]">
        {pick(
          "Kartu ucapan & catatan nilai emas non-kustodial · karatku.my.id",
          "Non-custodial gold greeting card & value record · karatku.my.id",
        )}
      </footer>
    </div>
  );
}
