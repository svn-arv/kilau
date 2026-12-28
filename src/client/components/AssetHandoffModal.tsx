import { useEffect, useMemo, useState } from "react";
import { Check, Copy, MessageCircle, Send, Share2, ShieldCheck, X } from "lucide-react";
import { formatGrams, getWibDateIso } from "../../shared/gold";
import type { DisposalType } from "../../shared/portfolio";
import type { FullAsset } from "../lib/api";
import { useI18n } from "../lib/i18n";
import { getBrandLabels } from "../lib/labels";
import {
  buildHandoffPayloadFromAsset,
  buildWhatsAppShareUrl,
  encodeHandoffLink,
} from "../lib/shareGold";
import { IosToggle } from "./IosToggle";

interface AssetHandoffModalProps {
  asset: FullAsset;
  defaultSenderName?: string;
  canMarkGifted: boolean;
  onMarkGifted: (input: {
    disposedAt: string;
    disposalType: DisposalType;
    salePriceIdr: number;
    buyerName: string | null;
    notes: string | null;
  }) => Promise<void>;
  onClose: () => void;
}

export function AssetHandoffModal({
  asset,
  defaultSenderName = "",
  canMarkGifted,
  onMarkGifted,
  onClose,
}: AssetHandoffModalProps) {
  const { locale, pick } = useI18n();
  const brandLabels = getBrandLabels(locale);

  const [recipientName, setRecipientName] = useState("");
  const [senderName, setSenderName] = useState(defaultSenderName);
  const [note, setNote] = useState("");
  const [includeSerial, setIncludeSerial] = useState(
    Boolean(asset.details.serialNumber),
  );
  const [includePurchasePrice, setIncludePurchasePrice] = useState(false);
  const [copied, setCopied] = useState(false);
  const [markingGifted, setMarkingGifted] = useState(false);
  const [markedGifted, setMarkedGifted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const handoffUrl = useMemo(() => {
    const payload = buildHandoffPayloadFromAsset({
      asset,
      senderName,
      recipientName,
      note,
      includeSerial,
      includePurchasePrice,
    });
    return encodeHandoffLink(window.location.origin, payload);
  }, [
    asset,
    senderName,
    recipientName,
    note,
    includeSerial,
    includePurchasePrice,
  ]);

  const subtitle = useMemo(() => {
    const parts = [
      asset.category === "logam_mulia" && asset.details.brand
        ? brandLabels[asset.details.brand]
        : asset.details.karatLabel ?? `${asset.details.purityPct}%`,
      formatGrams(asset.details.netGoldWeightG),
    ];
    return parts.join(" · ");
  }, [asset, brandLabels]);

  const shareText = useMemo(() => {
    const toPart = recipientName.trim()
      ? pick(`Untuk ${recipientName.trim()}, `, `For ${recipientName.trim()}, `)
      : "";
    return pick(
      `${toPart}berikut catatan serah terima emas "${asset.name}" (${subtitle}) di Karatku.\n\nSimpan ke brankas Anda:\n${handoffUrl}`,
      `${toPart}here is the gold handoff record for "${asset.name}" (${subtitle}) on Karatku.\n\nSave to your vault:\n${handoffUrl}`,
    );
  }, [recipientName, asset.name, subtitle, handoffUrl, pick]);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(handoffUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard error
    }
  }

  async function handleNativeShare() {
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: pick(
            `Serah Terima Emas: ${asset.name}`,
            `Gold Handoff: ${asset.name}`,
          ),
          text: shareText,
          url: handoffUrl,
        });
        return;
      } catch {
        // Fallback to copy
      }
    }
    await handleCopy();
  }

  async function handleMarkAsGifted() {
    setMarkingGifted(true);
    setError(null);
    try {
      await onMarkGifted({
        disposedAt: getWibDateIso(),
        disposalType: "gifted",
        salePriceIdr: 0,
        buyerName: recipientName.trim() || null,
        notes:
          note.trim() ||
          pick(
            "Dihibahkan via serah terima Karatku",
            "Gifted via Karatku handoff",
          ),
      });
      setMarkedGifted(true);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : pick(
              "Gagal menandai aset sebagai dihibahkan.",
              "Failed to mark asset as gifted.",
            ),
      );
    } finally {
      setMarkingGifted(false);
    }
  }

  return (
    <div
      className="animate-backdrop fixed inset-0 z-[55] flex items-end justify-center bg-black/50 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="animate-sheet sheet-scroll flex max-h-[92dvh] w-full max-w-md flex-col overflow-hidden rounded-t-[26px] bg-[var(--ground)] shadow-2xl sm:rounded-[24px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="nav-glass shrink-0 border-b border-[var(--sep)] px-4 pb-3 pt-2.5">
          <div className="mx-auto mb-2.5 h-[5px] w-9 rounded-full bg-black/15 sm:hidden" />
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-[15px] font-semibold text-[var(--ink)]">
              <Send className="h-4 w-4 text-[var(--accent)]" />
              {pick("Bagikan / Hibahkan Catatan", "Share / Gift Record")}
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
          <div className="mineral-group px-4 py-3">
            <p className="text-[15px] font-semibold text-[var(--ink)]">
              {asset.name}
            </p>
            <p className="tnum mt-0.5 text-[13px] text-[var(--ink-muted)]">
              {subtitle}
            </p>
          </div>

          <div className="flex items-start gap-2.5 rounded-2xl bg-[var(--malachite-bg)] px-3.5 py-2.5 text-[12px] text-[var(--malachite)]">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              {pick(
                <>
                  Lokasi penyimpanan Anda dan foto pribadi <strong>tidak</strong>{" "}
                  disertakan. Data catatan dikodekan langsung di tautan tanpa
                  disimpan di server.
                </>,
                <>
                  Your storage location and private photos are{" "}
                  <strong>never</strong> included. Record data stays directly in
                  the link fragment without touching our servers.
                </>,
              )}
            </span>
          </div>

          <div className="mineral-group space-y-3 p-4">
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="handoff-recipient"
                  className="group-label mb-1 block px-0.5"
                >
                  {pick("Penerima", "Recipient")}
                </label>
                <input
                  id="handoff-recipient"
                  value={recipientName}
                  onChange={(e) => setRecipientName(e.target.value)}
                  maxLength={60}
                  placeholder={pick("mis. Adik / Istri", "e.g. Spouse / Sibling")}
                  className="mineral-input"
                />
              </div>
              <div>
                <label
                  htmlFor="handoff-sender"
                  className="group-label mb-1 block px-0.5"
                >
                  {pick("Dari", "From")}
                </label>
                <input
                  id="handoff-sender"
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
                htmlFor="handoff-note"
                className="group-label mb-1 block px-0.5"
              >
                {pick("Catatan Serah Terima (Opsional)", "Handoff Note (Optional)")}
              </label>
              <input
                id="handoff-note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={280}
                placeholder={pick(
                  "mis. Surat asli ada di amplop putih",
                  "e.g. Original receipt is inside the white envelope",
                )}
                className="mineral-input"
              />
            </div>

            <div className="divide-y divide-[var(--sep)] border-t border-[var(--sep)] pt-1">
              {asset.details.serialNumber && (
                <div className="flex items-center justify-between py-2.5">
                  <div>
                    <p className="text-[14px] text-[var(--ink)]">
                      {pick("Sertakan nomor seri", "Include serial number")}
                    </p>
                    <p className="font-mono-code text-[11px] text-[var(--ink-muted)]">
                      {asset.details.serialNumber}
                    </p>
                  </div>
                  <IosToggle
                    checked={includeSerial}
                    ariaLabel={pick(
                      "Sertakan nomor seri dalam tautan serah terima",
                      "Include serial number in handoff link",
                    )}
                    onChange={setIncludeSerial}
                  />
                </div>
              )}
              <div className="flex items-center justify-between py-2.5">
                <div>
                  <p className="text-[14px] text-[var(--ink)]">
                    {pick("Sertakan harga beli", "Include purchase price")}
                  </p>
                  <p className="text-[11px] text-[var(--ink-muted)]">
                    {pick("Nonaktifkan bila ini hadiah", "Turn off if this is a gift")}
                  </p>
                </div>
                <IosToggle
                  checked={includePurchasePrice}
                  ariaLabel={pick(
                    "Sertakan harga beli dalam tautan serah terima",
                    "Include purchase price in handoff link",
                  )}
                  onChange={setIncludePurchasePrice}
                />
              </div>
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
              {pick("Kirim via WhatsApp", "Send via WhatsApp")}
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

          {canMarkGifted && (
            <div className="mineral-group space-y-2 p-3.5">
              {markedGifted ? (
                <p className="text-center text-[13px] font-medium text-[var(--malachite)]">
                  {pick(
                    "Aset ini sudah ditandai sebagai Dihibahkan di brankas Anda.",
                    "This asset is now marked as Gifted in your vault.",
                  )}
                </p>
              ) : (
                <>
                  <p className="text-[12px] text-[var(--ink-muted)]">
                    {pick(
                      "Sudah menyerahkan emas fisiknya? Tandai status aset di brankas Anda agar tidak lagi dihitung ke total aktif.",
                      "Already handed over the physical gold? Mark it as Gifted so it no longer counts toward active holdings.",
                    )}
                  </p>
                  <button
                    type="button"
                    disabled={markingGifted}
                    onClick={() => void handleMarkAsGifted()}
                    className="btn-tinted w-full text-[13px]"
                  >
                    {markingGifted
                      ? pick("Memperbarui...", "Updating...")
                      : pick(
                          "Tandai Aset Saya sebagai Dihibahkan",
                          "Mark My Asset as Gifted",
                        )}
                  </button>
                </>
              )}
              {error && (
                <p className="text-[12px] text-[var(--hematite)]">{error}</p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
