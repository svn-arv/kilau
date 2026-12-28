import { useEffect, useMemo, useState } from "react";
import { Check, Copy, Gift, MessageCircle, Share2, X } from "lucide-react";
import {
  calculateLmValuation,
  formatGrams,
  formatIdr,
  getWibDateIso,
  type GoldBrand,
} from "../../shared/gold";
import type { PriceSnapshotRow } from "../lib/api";
import { useI18n } from "../lib/i18n";
import { getBrandLabels } from "../lib/labels";
import {
  buildWhatsAppShareUrl,
  encodeGiftCardLink,
  getGiftDeliveryLabels,
  getGiftOccasionLabels,
  type GiftDeliveryType,
  type GiftOccasion,
} from "../lib/shareGold";
import { BrandSeal } from "./BrandSeal";
import { DecimalInput } from "./FormattedInputs";

interface GiftCardComposerModalProps {
  defaultSenderName?: string;
  snapshots: PriceSnapshotRow[];
  ref24kBuybackIdr: number;
  onClose: () => void;
}

const GRAM_PRESETS = [0.05, 0.1, 0.25, 0.5, 1, 2, 5];
const GIFT_BRANDS: GoldBrand[] = ["antam", "galeri24", "ubs", "minigold"];
const OCCASIONS: GiftOccasion[] = ["thr", "nikah", "aqiqah", "ultah", "hadiah"];

export function GiftCardComposerModal({
  defaultSenderName = "",
  snapshots,
  ref24kBuybackIdr,
  onClose,
}: GiftCardComposerModalProps) {
  const { locale, pick } = useI18n();
  const brandLabels = getBrandLabels(locale);
  const occasionLabels = getGiftOccasionLabels(locale);
  const deliveryLabels = getGiftDeliveryLabels(locale);

  const [occasion, setOccasion] = useState<GiftOccasion>("thr");
  const [delivery, setDelivery] = useState<GiftDeliveryType>("fisik");
  const [brand, setBrand] = useState<GoldBrand>("antam");
  const [grams, setGrams] = useState<number>(0.5);
  const [recipientName, setRecipientName] = useState("");
  const [senderName, setSenderName] = useState(defaultSenderName);
  const [message, setMessage] = useState(() =>
    locale === "en"
      ? "Wishing you blessings, joy, and lasting value."
      : "Semoga berkah, bermanfaat, dan nilainya terus bertumbuh.",
  );
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const estimatedIdr = useMemo(() => {
    if (!grams || grams <= 0) return 0;
    const exactSnap = snapshots.find(
      (s) => s.source === brand && s.denominationG === grams,
    );
    if (exactSnap?.sellPriceIdr) return Math.round(exactSnap.sellPriceIdr);

    const lmVal = calculateLmValuation({
      brand,
      netGoldWeightG: grams,
      snapshots,
    });
    if (lmVal && lmVal.sellValueIdr && lmVal.sellValueIdr > 0) {
      return Math.round(lmVal.sellValueIdr);
    }
    if (lmVal && lmVal.buybackValueIdr > 0) {
      return Math.round(lmVal.buybackValueIdr);
    }
    if (ref24kBuybackIdr > 0) {
      return Math.round(grams * ref24kBuybackIdr);
    }
    return 0;
  }, [brand, grams, snapshots, ref24kBuybackIdr]);

  const shareUrl = useMemo(() => {
    return encodeGiftCardLink(window.location.origin, {
      v: 1,
      kind: "kado",
      occasion,
      delivery,
      brand,
      grams: grams > 0 ? grams : 0.5,
      snapshotIdr: estimatedIdr,
      createdDate: getWibDateIso(),
      senderName,
      recipientName,
      message,
    });
  }, [
    occasion,
    delivery,
    brand,
    grams,
    estimatedIdr,
    senderName,
    recipientName,
    message,
  ]);

  const shareText = useMemo(() => {
    const label = occasionLabels[occasion];
    const toLine = recipientName.trim()
      ? pick(`Untuk ${recipientName.trim()}, `, `For ${recipientName.trim()}, `)
      : "";
    const valPart =
      estimatedIdr > 0 ? ` (~${formatIdr(estimatedIdr)})` : "";
    return pick(
      `${toLine}ada ${label} setara ${formatGrams(grams)} ${brandLabels[brand]}${valPart} di Karatku ✨\n\nBuka kartu & simpan ke brankas:\n${shareUrl}`,
      `${toLine}here is a ${label} equivalent to ${formatGrams(grams)} ${brandLabels[brand]}${valPart} on Karatku ✨\n\nOpen the card & save to your vault:\n${shareUrl}`,
    );
  }, [occasion, occasionLabels, recipientName, grams, brand, brandLabels, estimatedIdr, shareUrl, pick]);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  }

  async function handleNativeShare() {
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: `${occasionLabels[occasion]} — Karatku`,
          text: shareText,
          url: shareUrl,
        });
        return;
      } catch {
        // User cancelled or share failed; fall back to copy
      }
    }
    await handleCopy();
  }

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
              <Gift className="h-4 w-4 text-[var(--accent)]" />
              {pick("Kartu Kado / THR Emas", "Gold Gift Card")}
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
          {/* Live Luxury Card Preview */}
          <div className="titanium-card rounded-[22px] p-5">
            <div className="relative">
              <div className="flex items-center justify-between">
                <span className="rounded-full bg-white/10 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--titanium-warm)]">
                  {occasionLabels[occasion]}
                </span>
                <BrandSeal size="sm" />
              </div>

              <div className="mt-4">
                <p className="text-[12px] text-[#aba3a5]">
                  {recipientName.trim()
                    ? pick(`Untuk ${recipientName.trim()}`, `For ${recipientName.trim()}`)
                    : pick("Untuk Orang Tersayang", "For Someone Special")}
                </p>
                <p className="tnum mt-1 text-[28px] font-semibold leading-tight tracking-[-0.03em] text-[#f5f6f4]">
                  {formatGrams(grams)} · {brandLabels[brand]}
                </p>
                {estimatedIdr > 0 && (
                  <p className="tnum mt-0.5 text-[13px] font-medium text-[var(--titanium-warm)]">
                    {pick("Nilai acuan hari ini", "Today's reference value")}{" "}
                    {formatIdr(estimatedIdr)}
                  </p>
                )}
              </div>

              {message.trim() && (
                <p className="mt-3 rounded-xl bg-white/[0.06] px-3 py-2 text-[12px] italic leading-relaxed text-[#e5dfe0]">
                  &ldquo;{message.trim()}&rdquo;
                </p>
              )}

              <div className="mt-3 flex items-center justify-between text-[11px] text-[#aba3a5]">
                <span>
                  {senderName.trim()
                    ? pick(`Dari ${senderName.trim()}`, `From ${senderName.trim()}`)
                    : "Karatku"}
                </span>
                <span>
                  {delivery === "fisik"
                    ? pick("Emas Fisik", "Physical Gold")
                    : "Transfer / QRIS"}
                </span>
              </div>
            </div>
          </div>

          {/* Occasion chips */}
          <div className="no-scrollbar flex gap-1.5 overflow-x-auto py-0.5">
            {OCCASIONS.map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setOccasion(key)}
                className={`ios-press whitespace-nowrap rounded-full px-3.5 py-1.5 text-[12px] font-medium ${
                  occasion === key
                    ? "bg-[var(--basalt)] text-[#f5f6f4]"
                    : "bg-[var(--well)] text-[var(--ink-secondary)]"
                }`}
              >
                {occasionLabels[key]}
              </button>
            ))}
          </div>

          <div className="mineral-group space-y-3 p-4">
            {/* Delivery mode */}
            <div>
              <p className="group-label mb-1.5 px-0.5">
                {pick("Bentuk Pemberian", "Delivery Form")}
              </p>
              <div className="segmented-track grid-cols-2">
                {(["fisik", "transfer"] as const).map((key) => (
                  <button
                    key={key}
                    type="button"
                    data-active={delivery === key}
                    onClick={() => setDelivery(key)}
                    className="segmented-item"
                  >
                    {key === "fisik"
                      ? pick("Emas Fisik", "Physical Gold")
                      : "Transfer / QRIS"}
                  </button>
                ))}
              </div>
              <p className="mt-1 px-0.5 text-[11px] text-[var(--ink-muted)]">
                {deliveryLabels[delivery]}
              </p>
            </div>

            {/* Brand & Weight */}
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="gift-brand"
                  className="group-label mb-1 block px-0.5"
                >
                  {pick("Acuan Merek", "Reference Brand")}
                </label>
                <select
                  id="gift-brand"
                  value={brand}
                  onChange={(e) => setBrand(e.target.value as GoldBrand)}
                  className="mineral-input"
                >
                  {GIFT_BRANDS.map((b) => (
                    <option key={b} value={b}>
                      {brandLabels[b]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="gift-grams"
                  className="group-label mb-1 block px-0.5"
                >
                  {pick("Berat (gram)", "Weight (grams)")}
                </label>
                <DecimalInput
                  id="gift-grams"
                  value={grams}
                  onChange={(val) => setGrams(val ?? 0)}
                  placeholder="0.5"
                />
              </div>
            </div>

            <div className="no-scrollbar flex gap-1.5 overflow-x-auto">
              {GRAM_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setGrams(preset)}
                  className={`ios-press tnum whitespace-nowrap rounded-full px-3 py-1 text-[12px] font-medium ${
                    grams === preset
                      ? "bg-[var(--accent)] text-white"
                      : "bg-[var(--well)] text-[var(--ink-secondary)]"
                  }`}
                >
                  {preset}g
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="gift-recipient"
                  className="group-label mb-1 block px-0.5"
                >
                  {pick("Nama Penerima", "Recipient Name")}
                </label>
                <input
                  id="gift-recipient"
                  value={recipientName}
                  onChange={(e) => setRecipientName(e.target.value)}
                  maxLength={60}
                  placeholder={pick("mis. Nabila", "e.g. Nabila")}
                  className="mineral-input"
                />
              </div>
              <div>
                <label
                  htmlFor="gift-sender"
                  className="group-label mb-1 block px-0.5"
                >
                  {pick("Dari", "From")}
                </label>
                <input
                  id="gift-sender"
                  value={senderName}
                  onChange={(e) => setSenderName(e.target.value)}
                  maxLength={60}
                  placeholder={pick("Nama Anda", "Your name")}
                  className="mineral-input"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="gift-message"
                className="group-label mb-1 block px-0.5"
              >
                {pick("Ucapan", "Greeting Message")}
              </label>
              <textarea
                id="gift-message"
                rows={2}
                maxLength={280}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder={pick("Tulis pesan singkat...", "Write a short note...")}
                className="mineral-input min-h-[64px] resize-none py-2.5"
              />
            </div>
          </div>

          <div className="space-y-2">
            <a
              href={buildWhatsAppShareUrl(shareText)}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-primary flex w-full items-center justify-center gap-2 text-[15px]"
            >
              <MessageCircle className="h-4 w-4 text-[var(--titanium-warm)]" />
              {pick("Bagikan via WhatsApp", "Share via WhatsApp")}
            </a>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="btn-secondary flex items-center justify-center gap-1.5 text-[14px]"
              >
                {copied ? (
                  <Check className="h-4 w-4 text-[var(--malachite)]" />
                ) : (
                  <Copy className="h-4 w-4" />
                )}
                {copied
                  ? pick("Tersalin", "Copied")
                  : pick("Salin Tautan", "Copy Link")}
              </button>
              <button
                type="button"
                onClick={() => void handleNativeShare()}
                className="btn-secondary flex items-center justify-center gap-1.5 text-[14px]"
              >
                <Share2 className="h-4 w-4" />
                {pick("Bagikan...", "Share...")}
              </button>
            </div>
          </div>

          <p className="px-2 text-center text-[11px] leading-relaxed text-[var(--ink-muted)]">
            {pick(
              "Non-kustodial: Karatku tidak menahan uang atau emas. Data kartu disimpan langsung di tautan tanpa melewati server kami.",
              "Non-custodial: Karatku never holds funds or gold. Card data lives strictly in the link fragment without touching our servers.",
            )}
          </p>
        </div>
      </div>
    </div>
  );
}
