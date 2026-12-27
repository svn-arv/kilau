import { useEffect, useMemo, useState } from "react";
import { Check, Copy, MessageCircle, Send, Share2, ShieldCheck, X } from "lucide-react";
import { formatGrams, getWibDateIso } from "../../shared/gold";
import type { DisposalType } from "../../shared/portfolio";
import type { FullAsset } from "../lib/api";
import { BRAND_LABELS } from "../lib/labels";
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
        ? BRAND_LABELS[asset.details.brand]
        : asset.details.karatLabel ?? `${asset.details.purityPct}%`,
      formatGrams(asset.details.netGoldWeightG),
    ];
    return parts.join(" · ");
  }, [asset]);

  const shareText = useMemo(() => {
    const toPart = recipientName.trim() ? `Untuk ${recipientName.trim()}, ` : "";
    return `${toPart}berikut catatan serah terima emas "${asset.name}" (${subtitle}) di Karatku.\n\nSimpan ke brankas Anda:\n${handoffUrl}`;
  }, [recipientName, asset.name, subtitle, handoffUrl]);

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
          title: `Serah Terima Emas: ${asset.name}`,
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
        notes: note.trim() || "Dihibahkan via serah terima Karatku",
      });
      setMarkedGifted(true);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal menandai aset sebagai dihibahkan.",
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
              Bagikan / Hibahkan Catatan
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup"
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
              Lokasi penyimpanan Anda dan foto pribadi <strong>tidak</strong>{" "}
              disertakan. Data catatan dikodekan langsung di tautan tanpa
              disimpan di server.
            </span>
          </div>

          <div className="mineral-group space-y-3 p-4">
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="handoff-recipient"
                  className="group-label mb-1 block px-0.5"
                >
                  Penerima
                </label>
                <input
                  id="handoff-recipient"
                  value={recipientName}
                  onChange={(e) => setRecipientName(e.target.value)}
                  maxLength={60}
                  placeholder="mis. Adik / Istri"
                  className="mineral-input"
                />
              </div>
              <div>
                <label
                  htmlFor="handoff-sender"
                  className="group-label mb-1 block px-0.5"
                >
                  Dari
                </label>
                <input
                  id="handoff-sender"
                  value={senderName}
                  onChange={(e) => setSenderName(e.target.value)}
                  maxLength={60}
                  placeholder="Nama Anda"
                  className="mineral-input"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="handoff-note"
                className="group-label mb-1 block px-0.5"
              >
                Catatan Serah Terima (Opsional)
              </label>
              <input
                id="handoff-note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={280}
                placeholder="mis. Surat asli ada di amplop putih"
                className="mineral-input"
              />
            </div>

            <div className="divide-y divide-[var(--sep)] border-t border-[var(--sep)] pt-1">
              {asset.details.serialNumber && (
                <div className="flex items-center justify-between py-2.5">
                  <div>
                    <p className="text-[14px] text-[var(--ink)]">
                      Sertakan nomor seri
                    </p>
                    <p className="font-mono-code text-[11px] text-[var(--ink-muted)]">
                      {asset.details.serialNumber}
                    </p>
                  </div>
                  <IosToggle
                    checked={includeSerial}
                    ariaLabel="Sertakan nomor seri dalam tautan serah terima"
                    onChange={setIncludeSerial}
                  />
                </div>
              )}
              <div className="flex items-center justify-between py-2.5">
                <div>
                  <p className="text-[14px] text-[var(--ink)]">
                    Sertakan harga beli
                  </p>
                  <p className="text-[11px] text-[var(--ink-muted)]">
                    Nonaktifkan bila ini hadiah
                  </p>
                </div>
                <IosToggle
                  checked={includePurchasePrice}
                  ariaLabel="Sertakan harga beli dalam tautan serah terima"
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
              Kirim via WhatsApp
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
                {copied ? "Tersalin" : "Salin Tautan"}
              </button>
              <button
                type="button"
                onClick={() => void handleNativeShare()}
                className="btn-secondary flex items-center justify-center gap-1.5 text-[14px]"
              >
                <Share2 className="h-4 w-4" />
                Bagikan...
              </button>
            </div>
          </div>

          {canMarkGifted && (
            <div className="mineral-group space-y-2 p-3.5">
              {markedGifted ? (
                <p className="text-center text-[13px] font-medium text-[var(--malachite)]">
                  Aset ini sudah ditandai sebagai Dihibahkan di brankas Anda.
                </p>
              ) : (
                <>
                  <p className="text-[12px] text-[var(--ink-muted)]">
                    Sudah menyerahkan emas fisiknya? Tandai status aset di
                    brankas Anda agar tidak lagi dihitung ke total aktif.
                  </p>
                  <button
                    type="button"
                    disabled={markingGifted}
                    onClick={() => void handleMarkAsGifted()}
                    className="btn-tinted w-full text-[13px]"
                  >
                    {markingGifted
                      ? "Memperbarui..."
                      : "Tandai Aset Saya sebagai Dihibahkan"}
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
