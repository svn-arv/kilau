import { useState } from "react";
import { AlertCircle, CheckCircle2, Gift, Plus, Sparkles } from "lucide-react";
import {
  calculateLmValuation,
  formatGrams,
  formatIdr,
} from "../../shared/gold";
import type { PriceSnapshotRow } from "../lib/api";
import { BRAND_LABELS } from "../lib/labels";
import {
  GIFT_DELIVERY_LABELS,
  GIFT_OCCASION_LABELS,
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
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!card) {
    return (
      <div className="flex min-h-[100dvh] flex-col items-center justify-center px-5">
        <div className="animate-view mineral-group w-full max-w-sm space-y-4 p-6 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--hematite-bg)] text-[var(--hematite)]">
            <AlertCircle className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-[18px] font-semibold text-[var(--ink)]">
              Kartu kado tidak valid
            </h1>
            <p className="mt-1 text-[13px] text-[var(--ink-muted)]">
              Tautan kartu emas tidak lengkap atau rusak. Minta pengirim untuk
              mengirim ulang tautan.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenVault}
            className="btn-primary w-full text-[15px]"
          >
            Buka Karatku
          </button>
        </div>
      </div>
    );
  }

  const brandLabel = BRAND_LABELS[card.brand] ?? card.brand;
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
          : "Gagal menyimpan ke brankas Karatku.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex min-h-[100dvh] flex-col justify-between px-5 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] pt-[calc(env(safe-area-inset-top)+2rem)]">
      <div className="animate-view mx-auto flex w-full max-w-sm flex-1 flex-col justify-center space-y-4">
        <div className="flex flex-col items-center text-center">
          <BrandSeal size="md" />
          <p className="mt-2.5 text-[12px] font-medium uppercase tracking-[0.08em] text-[var(--accent)]">
            Kartu Kado Emas · Karatku
          </p>
        </div>

        {/* Luxury Metallic Gift Card */}
        <div className="titanium-card rounded-[24px] p-6">
          <div className="relative">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-semibold text-[var(--titanium-warm)]">
                <Gift className="h-3.5 w-3.5" />
                {GIFT_OCCASION_LABELS[card.occasion]}
              </span>
              <span className="font-mono-code text-[11px] text-[#aba3a5]">
                {card.createdDate}
              </span>
            </div>

            <div className="mt-5">
              {card.recipientName && (
                <p className="text-[13px] text-[#aba3a5]">
                  Untuk{" "}
                  <strong className="font-medium text-[#f5f6f4]">
                    {card.recipientName}
                  </strong>
                </p>
              )}
              <h1 className="tnum mt-1 text-[32px] font-semibold leading-tight tracking-[-0.03em] text-[#f5f6f4]">
                {formatGrams(card.grams)} {brandLabel}
              </h1>
              <p className="mt-1 text-[12px] text-[#c9c3c5]">
                {GIFT_DELIVERY_LABELS[card.delivery]}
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
                  Nilai Saat Diberikan
                </p>
                <p className="tnum mt-0.5 text-[15px] font-semibold text-[#f5f6f4]">
                  {card.snapshotIdr > 0 ? formatIdr(card.snapshotIdr) : "—"}
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-[0.06em] text-[#aba3a5]">
                  Est. Buyback Hari Ini
                </p>
                <p className="tnum mt-0.5 text-[15px] font-semibold text-[var(--titanium-warm)]">
                  {liveBuybackIdr > 0
                    ? formatIdr(Math.round(liveBuybackIdr))
                    : "Memuat..."}
                </p>
              </div>
            </div>

            {card.senderName && (
              <p className="mt-4 text-right text-[12px] text-[#aba3a5]">
                Dengan hangat,{" "}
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
                Tercatat di brankas Karatku Anda!
              </p>
              <button
                type="button"
                onClick={onOpenVault}
                className="btn-primary w-full text-[15px]"
              >
                Lihat di Brankas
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
                {saving ? "Menyimpan..." : "Simpan ke Brankas Karatku"}
              </button>
              <p className="text-center text-[11px] text-[var(--ink-muted)]">
                Langsung tercatat di perangkat Anda tanpa wajib membuat akun.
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
              Buat Kartu Sendiri
            </button>
            <button
              type="button"
              onClick={onOpenVault}
              className="btn-secondary text-[13px]"
            >
              Buka Brankas
            </button>
          </div>
        </div>
      </div>

      <footer className="mt-6 text-center text-[11px] text-[var(--ink-tertiary)]">
        Kartu ucapan &amp; catatan nilai emas non-kustodial · karatku.my.id
      </footer>
    </div>
  );
}
