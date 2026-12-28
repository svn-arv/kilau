import { useEffect, useMemo, useState } from "react";
import { FileText, Lock, Printer, ShieldCheck, X } from "lucide-react";
import { formatGrams, formatIdr, getWibDateIso } from "../../shared/gold";
import type { PortfolioSummary, ValuationSettings } from "../../shared/portfolio";
import type { FullAsset, PriceSnapshotRow, StorageLocation } from "../lib/api";
import { useI18n } from "../lib/i18n";

const DOSSIER_NOTE_STORAGE_KEY = "karatku:dossier-note:v1";

interface DossierPreviewModalProps {
  ownerLabel: string;
  assets: FullAsset[];
  locations: StorageLocation[];
  snapshots: PriceSnapshotRow[];
  summary: PortfolioSummary;
  settings: ValuationSettings;
  zakatEnabled: boolean;
  isPro: boolean;
  privacyBlur: string;
  onClose: () => void;
  onPrintDossier: (familyNote: string) => void;
  onOpenProPaywall: (highlight?: string) => void;
}

export function DossierPreviewModal({
  ownerLabel,
  assets,
  locations,
  summary,
  zakatEnabled,
  isPro,
  privacyBlur,
  onClose,
  onPrintDossier,
  onOpenProPaywall,
}: DossierPreviewModalProps) {
  const { pick } = useI18n();
  const [familyNote, setFamilyNote] = useState<string>(() => {
    try {
      return window.localStorage.getItem(DOSSIER_NOTE_STORAGE_KEY) ?? "";
    } catch {
      return "";
    }
  });

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  useEffect(() => {
    try {
      window.localStorage.setItem(DOSSIER_NOTE_STORAGE_KEY, familyNote);
    } catch {
      // Ignore storage errors
    }
  }, [familyNote]);

  const activeAssets = useMemo(
    () => assets.filter((a) => a.status === "owned" || a.status === "pawned"),
    [assets],
  );

  const locationSummary = useMemo(() => {
    const locById = new Map(locations.map((l) => [l.id, l.name]));
    const counts = new Map<string, number>();
    for (const asset of activeAssets) {
      const label = asset.storageLocationId
        ? (locById.get(asset.storageLocationId) ?? pick("Lokasi Lain", "Other Location"))
        : pick("Belum Ditentukan", "Unassigned");
      counts.set(label, (counts.get(label) ?? 0) + 1);
    }
    return Array.from(counts.entries());
  }, [activeAssets, locations, pick]);

  const sampleItems = activeAssets.slice(0, 3);
  const dateStr = getWibDateIso();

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
              <FileText className="h-4 w-4 text-[var(--accent)]" />
              {pick("Dossier PDF Brankas & Waris", "Vault & Estate PDF Dossier")}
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
          <p className="text-[13px] leading-relaxed text-[var(--ink-muted)]">
            {pick(
              "Dokumen inventaris siap cetak berisi lokasi penyimpanan, nomor seri, status surat, valuasi buyback, dan Zakat — agar keluarga tahu persis letak dan nilai emas Anda.",
              "A print-ready inventory report listing storage locations, serial numbers, receipt status, live buyback value, and Zakat — so your family always knows what you own and where to find it.",
            )}
          </p>

          {/* Miniature Printable Paper Preview */}
          <div className="rounded-[18px] border border-[#e4e4e7] bg-white p-4 text-[#18181b] shadow-sm">
            <div className="flex items-start justify-between border-b-2 border-[#1f1b1c] pb-2.5">
              <div>
                <p className="text-[13px] font-bold tracking-[-0.02em]">
                  {pick("Karatku — Dossier Brankas & Waris", "Karatku — Vault & Estate Dossier")}
                </p>
                <p className="text-[10px] text-[#66666f]">
                  {pick("Inventaris Pribadi · Rahasia", "Private Inventory · Confidential")}
                </p>
              </div>
              <div className="text-right text-[9px] text-[#52525b]">
                <p className="truncate max-w-[115px]">{ownerLabel}</p>
                <p>{dateStr} WIB</p>
              </div>
            </div>

            <div className="mt-3 grid grid-cols-3 gap-1.5">
              <div className="rounded-lg border border-[#e4e4e7] bg-[#fafafa] p-2">
                <p className="text-[8px] uppercase tracking-[0.04em] text-[#71717a]">
                  {pick("Buyback", "Buyback")}
                </p>
                <p className={`tnum mt-0.5 text-[11px] font-semibold ${privacyBlur}`}>
                  {formatIdr(Math.round(summary.totalBuybackIdr))}
                </p>
              </div>
              <div className="rounded-lg border border-[#e4e4e7] bg-[#fafafa] p-2">
                <p className="text-[8px] uppercase tracking-[0.04em] text-[#71717a]">
                  {pick("Murni 24K", "Pure 24K")}
                </p>
                <p className="tnum mt-0.5 text-[11px] font-semibold">
                  {formatGrams(summary.totalPureGrams)}
                </p>
              </div>
              <div className="rounded-lg border border-[#e4e4e7] bg-[#fafafa] p-2">
                <p className="text-[8px] uppercase tracking-[0.04em] text-[#71717a]">
                  {pick("Aset", "Items")}
                </p>
                <p className="tnum mt-0.5 text-[11px] font-semibold">
                  {activeAssets.length}
                </p>
              </div>
            </div>

            {familyNote.trim() && (
              <div className="mt-2.5 rounded-lg border border-[#e7d5d8] border-l-[3px] border-l-[#944b56] bg-[#fdf9fa] px-2.5 py-2">
                <p className="text-[8px] font-semibold uppercase tracking-[0.05em] text-[#944b56]">
                  {pick("Catatan untuk Keluarga", "Note for Family & Heirs")}
                </p>
                <p className="mt-0.5 line-clamp-2 text-[10px] text-[#27272a]">
                  {familyNote.trim()}
                </p>
              </div>
            )}

            <div className="mt-3 space-y-1.5">
              <p className="text-[9px] font-semibold uppercase tracking-[0.04em] text-[#71717a]">
                {locationSummary.length > 0
                  ? locationSummary.map(([loc, count]) => `${loc} (${count})`).join(" · ")
                  : pick("Contoh daftar per lokasi", "Grouped by storage location")}
              </p>
              {sampleItems.length > 0 ? (
                <div className="divide-y divide-[#ececef] rounded-lg border border-[#ececef]">
                  {sampleItems.map((asset) => (
                    <div
                      key={asset.id}
                      className="flex items-center justify-between px-2.5 py-1.5 text-[10px]"
                    >
                      <span className="truncate pr-2 font-medium">{asset.name}</span>
                      <span className="tnum shrink-0 text-[#52525b]">
                        {formatGrams(asset.details.netGoldWeightG)}
                      </span>
                    </div>
                  ))}
                  {activeAssets.length > 3 && (
                    <div className="px-2.5 py-1 text-center text-[9px] text-[#71717a]">
                      +{activeAssets.length - 3}{" "}
                      {pick("item lainnya di PDF lengkap", "more item(s) in full PDF")}
                    </div>
                  )}
                </div>
              ) : (
                <p className="rounded-lg bg-[#f4f4f5] px-2.5 py-2 text-[10px] text-[#71717a]">
                  {pick(
                    "Belum ada aset aktif — tambahkan emas agar muncul rapi per lokasi.",
                    "No active assets yet — add gold to preview items grouped by location.",
                  )}
                </p>
              )}
            </div>

            {zakatEnabled && (
              <div className="mt-2.5 flex items-center justify-between rounded-lg border border-[#e4e4e7] bg-[#fdfbfc] px-2.5 py-1.5 text-[9px]">
                <span className="font-semibold text-[#944b56]">
                  {pick("Ringkasan Zakat Emas", "Gold Zakat Summary")}
                </span>
                <span className="tnum text-[#52525b]">
                  {Math.min(100, summary.zakat.nisabProgressPct).toFixed(0)}% / 85 g
                </span>
              </div>
            )}
          </div>

          {/* Family / Heir Note Editor */}
          <div className="mineral-group space-y-1.5 p-4">
            <label htmlFor="dossier-family-note" className="group-label block px-0.5">
              {pick(
                "Catatan untuk Keluarga / Ahli Waris (Opsional)",
                "Note for Family & Heirs (Optional)",
              )}
            </label>
            <textarea
              id="dossier-family-note"
              rows={3}
              maxLength={600}
              value={familyNote}
              onChange={(e) => setFamilyNote(e.target.value)}
              placeholder={pick(
                "mis. Kunci SDB ada di laci kerja. Hubungi pasangan atau notaris bila diperlukan.",
                "e.g. Safe deposit box key is in the study drawer. Contact spouse or notary if needed.",
              )}
              className="mineral-input min-h-[78px] resize-none py-2.5 text-[13px]"
            />
            <p className="flex items-center gap-1.5 px-0.5 text-[11px] text-[var(--ink-muted)]">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[var(--malachite)]" />
              {pick(
                "Hanya disimpan di perangkat ini dan dicetak langsung ke PDF.",
                "Stored locally on this device only and printed directly into the PDF.",
              )}
            </p>
          </div>

          {isPro ? (
            <button
              type="button"
              onClick={() => onPrintDossier(familyNote)}
              className="btn-primary flex w-full items-center justify-center gap-2 text-[15px]"
            >
              <Printer className="h-4 w-4 text-[var(--titanium-warm)]" />
              {pick("Cetak / Simpan PDF", "Print / Save as PDF")}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenProPaywall(
                  pick("Dossier PDF Brankas & Waris", "Vault & Estate PDF Dossier"),
                );
              }}
              className="btn-primary flex w-full items-center justify-center gap-2 text-[15px]"
            >
              <Lock className="h-4 w-4 text-[var(--titanium-warm)]" />
              {pick(
                "Buka Dossier PDF dengan Karatku Pro",
                "Unlock PDF Dossier with Karatku Pro",
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
