import { useEffect, useState, type FormEvent } from "react";
import {
  Camera,
  Coins,
  ExternalLink,
  FileText,
  Send,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  calculatePureGoldGrams,
  formatGrams,
  formatIdr,
  getWibDateIso,
} from "../../shared/gold";
import type {
  DisposalType,
  DocType,
  ValuationExplanation,
} from "../../shared/portfolio";
import {
  deleteAssetDocument,
  getSignedDocumentUrl,
  uploadAssetDocument,
  type AssetDocumentRow,
  type FullAsset,
  type StorageLocation,
} from "../lib/api";
import {
  deleteGuestAssetDocument,
  getLocalDocumentUrl,
  GUEST_USER_ID,
  isLocalStoragePath,
  uploadGuestAssetDocument,
} from "../lib/localVault";
import { isPdfPath } from "../lib/image";
import {
  BRAND_LABELS,
  CATEGORY_LABELS,
  DISPOSAL_LABELS,
  DOC_TYPE_LABELS,
  GOLD_COLOR_LABELS,
  GOLD_COLOR_OPTIONS,
  JEWELRY_TYPE_LABELS,
  STATUS_LABELS,
} from "../lib/labels";
import { AssetHandoffModal } from "./AssetHandoffModal";
import { CurrencyInput } from "./FormattedInputs";

interface AssetDetailModalProps {
  userId: string;
  asset: FullAsset;
  explanation: ValuationExplanation;
  locations: StorageLocation[];
  privacyBlur: string;
  onClose: () => void;
  onEdit: () => void;
  onDelete: () => Promise<void>;
  onDispose: (input: {
    disposedAt: string;
    disposalType: DisposalType;
    salePriceIdr: number;
    buyerName: string | null;
    notes: string | null;
  }) => Promise<void>;
  onDocumentsChanged: () => Promise<void>;
}

const MODE_LABELS: Record<ValuationExplanation["mode"], string> = {
  lm_exact: "Pecahan tepat merek",
  lm_brand_gram: "Harga per gram merek",
  lm_ref_fallback: "Fallback harga acuan 24K",
  jewelry: "Harga pasar emas 24K",
  jewelry_invoice: "Harga nota toko",
};

export function AssetDetailModal({
  userId,
  asset,
  explanation,
  locations,
  privacyBlur,
  onClose,
  onEdit,
  onDelete,
  onDispose,
  onDocumentsChanged,
}: AssetDetailModalProps) {
  const isGuest = userId === GUEST_USER_ID;
  const [signedUrls, setSignedUrls] = useState<Record<string, string>>({});
  const [lightboxDoc, setLightboxDoc] = useState<{
    url: string;
    label: string;
  } | null>(null);
  const [docType, setDocType] = useState<DocType>("receipt");
  const [uploading, setUploading] = useState(false);
  const [showDispose, setShowDispose] = useState(false);
  const [showHandoff, setShowHandoff] = useState(false);
  const [disposalType, setDisposalType] = useState<DisposalType>("sold");
  const [disposedAt, setDisposedAt] = useState(() => getWibDateIso());
  const [salePriceIdr, setSalePriceIdr] = useState(
    Math.round(explanation.estimatedBuybackIdr),
  );
  const [buyerName, setBuyerName] = useState("");
  const [disposalNotes, setDisposalNotes] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (lightboxDoc) {
        setLightboxDoc(null);
      } else {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [lightboxDoc, onClose]);

  useEffect(() => {
    let active = true;
    const createdBlobUrls: string[] = [];

    async function loadUrls() {
      const entries = await Promise.all(
        asset.documents.map(async (doc) => {
          try {
            if (isLocalStoragePath(doc.storage_path)) {
              const url = await getLocalDocumentUrl(doc.storage_path);
              if (url.startsWith("blob:")) createdBlobUrls.push(url);
              return [doc.id, url] as const;
            }
            const url = await getSignedDocumentUrl(doc.storage_path);
            return [doc.id, url] as const;
          } catch {
            return [doc.id, ""] as const;
          }
        }),
      );
      if (active) {
        setSignedUrls(Object.fromEntries(entries));
      } else {
        for (const u of createdBlobUrls) URL.revokeObjectURL(u);
      }
    }
    if (asset.documents.length > 0) {
      void loadUrls();
    } else {
      setSignedUrls({});
    }
    return () => {
      active = false;
      for (const u of createdBlobUrls) URL.revokeObjectURL(u);
    };
  }, [asset.documents]);

  const locationName =
    locations.find((loc) => loc.id === asset.storageLocationId)?.name ??
    "Belum ditentukan";
  const totalCost = asset.purchasePriceIdr + asset.makingFeeIdr;
  const pnl = asset.disposal
    ? asset.disposal.salePriceIdr - totalCost
    : explanation.estimatedBuybackIdr - totalCost;
  const pnlPct = totalCost > 0 ? (pnl / totalCost) * 100 : 0;
  const pureGrams = calculatePureGoldGrams(
    asset.details.netGoldWeightG,
    asset.details.purityPct,
  );
  const isActive = asset.status === "owned" || asset.status === "pawned";
  const hasReceiptDoc = asset.documents.some((d) => d.doc_type === "receipt");
  const missingReceiptFile = asset.details.hasReceipt && !hasReceiptDoc;
  const colorSwatch = GOLD_COLOR_OPTIONS.find(
    (c) => c.value === asset.details.goldColor,
  )?.swatch;
  const showInvoiceBasisHint =
    explanation.mode === "jewelry" && totalCost > 0 && Math.abs(pnlPct) >= 40;

  async function handleUpload(type: DocType, file: File | undefined) {
    if (!file) return;
    setError(null);
    setUploading(true);
    try {
      if (isGuest) {
        await uploadGuestAssetDocument(asset.id, type, file);
      } else {
        await uploadAssetDocument(userId, asset.id, type, file);
      }
      await onDocumentsChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal unggah dokumen.");
    } finally {
      setUploading(false);
    }
  }

  async function handleDeleteDoc(doc: AssetDocumentRow) {
    setError(null);
    try {
      if (isLocalStoragePath(doc.storage_path) || isGuest) {
        await deleteGuestAssetDocument(doc);
      } else {
        await deleteAssetDocument(doc);
      }
      await onDocumentsChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal hapus dokumen.");
    }
  }

  async function handleDisposeSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      await onDispose({
        disposedAt,
        disposalType,
        salePriceIdr,
        buyerName: buyerName || null,
        notes: disposalNotes || null,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal mencatat keluar.");
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="animate-sheet sheet-scroll flex max-h-[93dvh] w-full max-w-md flex-col overflow-hidden rounded-t-[26px] bg-[var(--ground)] shadow-2xl sm:rounded-[24px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="nav-glass shrink-0 border-b border-[var(--sep)] px-4 pb-3 pt-2.5">
          <div className="mx-auto mb-2.5 h-[5px] w-9 rounded-full bg-black/15 sm:hidden" />
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={onClose}
              className="ios-press min-w-[52px] text-left text-[16px] text-[var(--ink-secondary)]"
            >
              Tutup
            </button>
            <p className="truncate px-2 text-[15px] font-semibold tracking-[-0.015em] text-[var(--ink)]">
              {CATEGORY_LABELS[asset.category]}
            </p>
            <button
              type="button"
              onClick={onEdit}
              className="ios-press min-w-[52px] text-right text-[16px] font-semibold text-[var(--accent)]"
            >
              Edit
            </button>
          </div>
        </div>

        <div className="sheet-scroll flex-1 space-y-5 overflow-y-auto px-4 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] pt-4">
          <div>
            <h2 className="px-0.5 text-[24px] font-semibold leading-tight tracking-[-0.025em] text-[var(--ink)]">
              {asset.name}
            </h2>
            <p className="mt-0.5 px-0.5 text-[13px] text-[var(--ink-muted)]">
              {STATUS_LABELS[asset.status]} &middot; {locationName}
            </p>

            <div className="titanium-card mt-3 rounded-[22px] p-5">
              <div className="relative">
                <p className="text-[12px] font-medium text-[var(--titanium-muted)]">
                  {asset.disposal ? "Harga Jual Aktual" : "Estimasi Buyback"}
                </p>
                <p
                  className={`tnum mt-1.5 text-[32px] font-semibold leading-none tracking-[-0.03em] text-[#f4f6f4] ${privacyBlur}`}
                >
                  {formatIdr(
                    Math.round(
                      asset.disposal
                        ? asset.disposal.salePriceIdr
                        : explanation.estimatedBuybackIdr,
                    ),
                  )}
                </p>

                <div className="mt-4 grid grid-cols-2 gap-3 border-t border-white/[0.1] pt-3">
                  <div>
                    <p className="text-[11px] text-[var(--titanium-muted)]">
                      Total Modal
                    </p>
                    <p
                      className={`tnum mt-0.5 text-[13px] font-medium text-[#eceeea] ${privacyBlur}`}
                    >
                      {formatIdr(totalCost)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-[var(--titanium-muted)]">
                      {asset.disposal ? "Realisasi P&L" : "Potensi P&L"}
                    </p>
                    <p
                      className={`tnum mt-0.5 text-[13px] font-medium ${privacyBlur} ${
                        pnl >= 0
                          ? "text-[var(--malachite-dark)]"
                          : "text-[var(--hematite-dark)]"
                      }`}
                    >
                      {pnl >= 0 ? "+" : ""}
                      {formatIdr(Math.round(pnl))} ({pnlPct.toFixed(1)}%)
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <section>
            <p className="group-label mb-1.5 px-4">Rincian Valuasi</p>
            <dl className="mineral-group overflow-hidden text-[14px]">
              <div className="flex items-center justify-between px-4 py-3">
                <dt className="text-[var(--ink-muted)]">Dasar hitung</dt>
                <dd className="font-medium text-[var(--ink)]">
                  {MODE_LABELS[explanation.mode]}
                </dd>
              </div>

              {(explanation.mode === "jewelry" ||
                explanation.mode === "jewelry_invoice") && (
                <>
                  <div className="ml-4 h-px bg-[var(--sep)]" />
                  <div className="px-4 py-3">
                    <div className="flex items-center justify-between">
                      <dt className="text-[var(--ink-muted)]">
                        {explanation.mode === "jewelry_invoice"
                          ? "Harga nota toko"
                          : "Nilai emas sebelum potongan"}
                      </dt>
                      <dd className={`tnum text-[var(--ink)] ${privacyBlur}`}>
                        {formatIdr(Math.round(explanation.grossMetalValueIdr))}
                      </dd>
                    </div>
                    <p className="tnum mt-0.5 text-[11px] text-[var(--ink-tertiary)]">
                      {explanation.mode === "jewelry_invoice"
                        ? "Mengikuti nominal beli yang tertera pada surat toko"
                        : `${formatGrams(asset.details.netGoldWeightG)} × ${asset.details.purityPct}% × ${privacyBlur ? "••••" : formatIdr(explanation.ref24kBuybackIdr)}`}
                    </p>
                  </div>
                  <div className="ml-4 h-px bg-[var(--sep)]" />
                  <div className="flex items-center justify-between px-4 py-3">
                    <dt className="text-[var(--ink-muted)]">
                      Potongan{" "}
                      {asset.details.hasReceipt
                        ? "(surat toko)"
                        : "(tanpa surat)"}
                    </dt>
                    <dd
                      className={`tnum font-medium text-[var(--hematite)] ${privacyBlur}`}
                    >
                      -{formatIdr(Math.round(explanation.cutIdrApplied))}
                      {explanation.cutPctApplied > 0
                        ? ` (${explanation.cutPctApplied}%)`
                        : " (flat)"}
                    </dd>
                  </div>
                  {asset.makingFeeIdr > 0 && (
                    <>
                      <div className="ml-4 h-px bg-[var(--sep)]" />
                      <div className="flex items-center justify-between px-4 py-3">
                        <dt className="text-[var(--ink-muted)]">
                          Ongkos bikin (tidak kembali)
                        </dt>
                        <dd
                          className={`tnum text-[var(--ink-secondary)] ${privacyBlur}`}
                        >
                          {formatIdr(asset.makingFeeIdr)}
                        </dd>
                      </div>
                    </>
                  )}
                </>
              )}

              {explanation.mode !== "jewelry" &&
                explanation.mode !== "jewelry_invoice" && (
                  <>
                    <div className="ml-4 h-px bg-[var(--sep)]" />
                    <div className="flex items-center justify-between px-4 py-3">
                      <dt className="text-[var(--ink-muted)]">
                        Setara murni 24K
                      </dt>
                      <dd className="tnum text-[var(--ink)]">
                        {formatGrams(explanation.pureGrams)}
                      </dd>
                    </div>
                    {explanation.estimatedSellIdr !== null && (
                      <>
                        <div className="ml-4 h-px bg-[var(--sep)]" />
                        <div className="flex items-center justify-between px-4 py-3">
                          <dt className="text-[var(--ink-muted)]">
                            Harga jual hari ini
                          </dt>
                          <dd
                            className={`tnum text-[var(--ink)] ${privacyBlur}`}
                          >
                            {formatIdr(Math.round(explanation.estimatedSellIdr))}
                          </dd>
                        </div>
                      </>
                    )}
                    {explanation.spreadIdr !== null && (
                      <>
                        <div className="ml-4 h-px bg-[var(--sep)]" />
                        <div className="flex items-center justify-between px-4 py-3">
                          <dt className="text-[var(--ink-muted)]">Spread</dt>
                          <dd
                            className={`tnum text-[var(--ink-secondary)] ${privacyBlur}`}
                          >
                            {formatIdr(Math.round(explanation.spreadIdr))}
                          </dd>
                        </div>
                      </>
                    )}
                  </>
                )}
            </dl>

            {showInvoiceBasisHint && (
              <p className="mt-2 px-4 text-[12px] leading-relaxed text-[var(--ink-muted)]">
                Selisih cukup besar karena dihitung dari harga pasar 24K. Jika
                toko membeli kembali dari harga nota, ketuk <strong>Edit</strong>{" "}
                lalu pilih <strong>Harga Nota Toko</strong>.
              </p>
            )}
          </section>

          <section>
            <p className="group-label mb-1.5 px-4">Spesifikasi</p>
            <dl className="mineral-group overflow-hidden text-[14px]">
              <div className="flex items-center justify-between px-4 py-3">
                <dt className="text-[var(--ink-muted)]">Berat bersih</dt>
                <dd className="tnum text-[var(--ink)]">
                  {formatGrams(asset.details.netGoldWeightG)}
                </dd>
              </div>
              {asset.category === "perhiasan" && (
                <>
                  <div className="ml-4 h-px bg-[var(--sep)]" />
                  <div className="flex items-center justify-between px-4 py-3">
                    <dt className="text-[var(--ink-muted)]">Berat kotor</dt>
                    <dd className="tnum text-[var(--ink)]">
                      {formatGrams(asset.details.grossWeightG)}
                    </dd>
                  </div>
                </>
              )}
              <div className="ml-4 h-px bg-[var(--sep)]" />
              <div className="flex items-center justify-between px-4 py-3">
                <dt className="text-[var(--ink-muted)]">Kadar</dt>
                <dd className="tnum text-[var(--ink)]">
                  {asset.details.karatLabel ?? "Custom"} (
                  {asset.details.purityPct}%)
                </dd>
              </div>
              <div className="ml-4 h-px bg-[var(--sep)]" />
              <div className="flex items-center justify-between px-4 py-3">
                <dt className="text-[var(--ink-muted)]">Setara 24K</dt>
                <dd className="tnum text-[var(--ink)]">
                  {formatGrams(pureGrams)}
                </dd>
              </div>
              <div className="ml-4 h-px bg-[var(--sep)]" />
              <div className="flex items-center justify-between px-4 py-3">
                <dt className="text-[var(--ink-muted)]">Tanggal beli</dt>
                <dd className="tnum text-[var(--ink)]">{asset.acquiredAt}</dd>
              </div>
              {asset.category === "logam_mulia" && asset.details.brand && (
                <>
                  <div className="ml-4 h-px bg-[var(--sep)]" />
                  <div className="flex items-center justify-between px-4 py-3">
                    <dt className="text-[var(--ink-muted)]">Merek</dt>
                    <dd className="text-[var(--ink)]">
                      {BRAND_LABELS[asset.details.brand]}
                    </dd>
                  </div>
                </>
              )}
              {asset.category === "logam_mulia" && asset.details.series && (
                <>
                  <div className="ml-4 h-px bg-[var(--sep)]" />
                  <div className="flex items-center justify-between px-4 py-3">
                    <dt className="text-[var(--ink-muted)]">Seri</dt>
                    <dd className="text-[var(--ink)]">{asset.details.series}</dd>
                  </div>
                </>
              )}
              {asset.category === "logam_mulia" && asset.details.productionYear && (
                <>
                  <div className="ml-4 h-px bg-[var(--sep)]" />
                  <div className="flex items-center justify-between px-4 py-3">
                    <dt className="text-[var(--ink-muted)]">Tahun cetak</dt>
                    <dd className="tnum text-[var(--ink)]">
                      {asset.details.productionYear}
                    </dd>
                  </div>
                </>
              )}
              {asset.category === "logam_mulia" && (
                <>
                  <div className="ml-4 h-px bg-[var(--sep)]" />
                  <div className="flex items-center justify-between px-4 py-3">
                    <dt className="text-[var(--ink-muted)]">Kemasan</dt>
                    <dd className="text-[var(--ink)]">
                      {asset.details.packagingIntact ? "Utuh" : "Terbuka"}
                    </dd>
                  </div>
                </>
              )}
              {asset.details.serialNumber && (
                <>
                  <div className="ml-4 h-px bg-[var(--sep)]" />
                  <div className="flex items-center justify-between px-4 py-3">
                    <dt className="text-[var(--ink-muted)]">No. seri</dt>
                    <dd className="font-mono-code text-[13px] text-[var(--ink)]">
                      {asset.details.serialNumber}
                    </dd>
                  </div>
                </>
              )}
              {asset.category === "perhiasan" && asset.details.jewelryType && (
                <>
                  <div className="ml-4 h-px bg-[var(--sep)]" />
                  <div className="flex items-center justify-between px-4 py-3">
                    <dt className="text-[var(--ink-muted)]">Jenis</dt>
                    <dd className="text-[var(--ink)]">
                      {JEWELRY_TYPE_LABELS[asset.details.jewelryType]}
                    </dd>
                  </div>
                </>
              )}
              {asset.category === "perhiasan" && asset.details.goldColor && (
                <>
                  <div className="ml-4 h-px bg-[var(--sep)]" />
                  <div className="flex items-center justify-between px-4 py-3">
                    <dt className="text-[var(--ink-muted)]">Warna</dt>
                    <dd className="flex items-center gap-1.5 text-[var(--ink)]">
                      <span
                        className="h-3 w-3 rounded-full border border-black/15"
                        style={{ backgroundColor: colorSwatch }}
                      />
                      {GOLD_COLOR_LABELS[asset.details.goldColor]}
                    </dd>
                  </div>
                </>
              )}
              {asset.details.invoiceNumber && (
                <>
                  <div className="ml-4 h-px bg-[var(--sep)]" />
                  <div className="flex items-center justify-between px-4 py-3">
                    <dt className="text-[var(--ink-muted)]">No. surat</dt>
                    <dd className="font-mono-code text-[13px] text-[var(--ink)]">
                      {asset.details.invoiceNumber}
                    </dd>
                  </div>
                </>
              )}
              {asset.sellerName && (
                <>
                  <div className="ml-4 h-px bg-[var(--sep)]" />
                  <div className="flex items-center justify-between px-4 py-3">
                    <dt className="text-[var(--ink-muted)]">Toko</dt>
                    <dd className="text-[var(--ink)]">{asset.sellerName}</dd>
                  </div>
                </>
              )}
              {asset.notes && (
                <>
                  <div className="ml-4 h-px bg-[var(--sep)]" />
                  <div className="px-4 py-3">
                    <dt className="text-[12px] text-[var(--ink-muted)]">
                      Catatan
                    </dt>
                    <dd className="mt-1 text-[14px] text-[var(--ink-secondary)]">
                      {asset.notes}
                    </dd>
                  </div>
                </>
              )}
            </dl>
          </section>

          <section>
            <div className="mb-1.5 flex items-baseline justify-between px-4">
              <p className="group-label">Brankas Surat &amp; Foto</p>
              <span className="tnum text-[11px] text-[var(--ink-tertiary)]">
                {asset.documents.length} arsip
              </span>
            </div>

            <div className="mineral-group space-y-3 p-4">
              {missingReceiptFile && (
                <p className="rounded-xl bg-[var(--hematite-bg)] px-3 py-2 text-[12px] text-[var(--hematite)]">
                  Surat toko ditandai ada, tetapi fotonya belum diunggah.
                </p>
              )}

              <div className="flex gap-2">
                <select
                  value={docType}
                  onChange={(e) => setDocType(e.target.value as DocType)}
                  className="mineral-input !w-auto max-w-[152px] !pl-3 text-[13px]"
                >
                  {(Object.keys(DOC_TYPE_LABELS) as DocType[]).map((key) => (
                    <option key={key} value={key}>
                      {DOC_TYPE_LABELS[key]}
                    </option>
                  ))}
                </select>
                <label className="btn-primary flex flex-1 cursor-pointer items-center justify-center gap-1.5 px-3 text-[13px]">
                  <Upload className="h-3.5 w-3.5" />
                  {uploading ? "Mengunggah..." : "Unggah"}
                  <input
                    type="file"
                    accept="image/*,application/pdf"
                    className="hidden"
                    disabled={uploading}
                    onChange={(e) => {
                      void handleUpload(docType, e.target.files?.[0]);
                      e.target.value = "";
                    }}
                  />
                </label>
                <label
                  className="btn-secondary flex h-[46px] w-[46px] shrink-0 cursor-pointer items-center justify-center"
                  title="Ambil foto dengan kamera"
                >
                  <Camera className="h-4 w-4" />
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    className="hidden"
                    disabled={uploading}
                    onChange={(e) => {
                      void handleUpload(docType, e.target.files?.[0]);
                      e.target.value = "";
                    }}
                  />
                </label>
              </div>

              {asset.documents.length > 0 && (
                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  {asset.documents.map((doc) => {
                    const url = signedUrls[doc.id];
                    const isPdf = isPdfPath(doc.storage_path);
                    const label =
                      DOC_TYPE_LABELS[doc.doc_type as DocType] ?? doc.doc_type;

                    return (
                      <div
                        key={doc.id}
                        className="overflow-hidden rounded-2xl border border-[var(--sep)] bg-[var(--surface-subtle)]"
                      >
                        {url && !isPdf ? (
                          <button
                            type="button"
                            onClick={() => setLightboxDoc({ url, label })}
                            className="block h-28 w-full overflow-hidden bg-[var(--well)]"
                          >
                            <img
                              src={url}
                              alt={label}
                              className="h-full w-full object-cover"
                            />
                          </button>
                        ) : (
                          <div className="flex h-28 w-full flex-col items-center justify-center gap-1 bg-[var(--well)] text-[var(--ink-secondary)]">
                            <FileText className="h-6 w-6" />
                            <span className="text-[11px] font-medium">
                              {isPdf ? "PDF" : "Memuat..."}
                            </span>
                          </div>
                        )}

                        <div className="flex items-center justify-between px-2.5 py-2 text-[12px]">
                          <div className="min-w-0">
                            <p className="truncate font-medium text-[var(--ink)]">
                              {label}
                            </p>
                            <p className="tnum text-[11px] text-[var(--ink-muted)]">
                              {doc.uploaded_at.slice(0, 10)}
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center">
                            {url && (
                              <a
                                href={url}
                                target="_blank"
                                rel="noreferrer"
                                className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--ink-muted)] hover:bg-[var(--well)]"
                                aria-label="Buka file asli"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                              </a>
                            )}
                            <button
                              type="button"
                              onClick={() => void handleDeleteDoc(doc)}
                              className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--hematite)] hover:bg-[var(--hematite-bg)]"
                              aria-label="Hapus dokumen"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          {showDispose && isActive && (
            <form
              onSubmit={handleDisposeSubmit}
              className="mineral-group space-y-2.5 p-4"
            >
              <p className="text-[15px] font-semibold text-[var(--ink)]">
                Cairkan / Catat Aset Keluar
              </p>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={disposalType}
                  onChange={(e) => {
                    const nextType = e.target.value as DisposalType;
                    setDisposalType(nextType);
                    if (nextType === "gifted") {
                      setSalePriceIdr(0);
                    } else if (salePriceIdr === 0) {
                      setSalePriceIdr(
                        Math.round(explanation.estimatedBuybackIdr),
                      );
                    }
                  }}
                  className="mineral-input"
                >
                  {(Object.keys(DISPOSAL_LABELS) as DisposalType[]).map(
                    (key) => (
                      <option key={key} value={key}>
                        {DISPOSAL_LABELS[key]}
                      </option>
                    ),
                  )}
                </select>
                <input
                  type="date"
                  required
                  value={disposedAt}
                  onChange={(e) => setDisposedAt(e.target.value)}
                  className="mineral-input tnum"
                />
              </div>
              <CurrencyInput
                value={salePriceIdr}
                onChange={(val) => setSalePriceIdr(val ?? 0)}
                placeholder="Harga jual aktual (Rp)"
              />
              <input
                value={buyerName}
                onChange={(e) => setBuyerName(e.target.value)}
                placeholder="Pembeli / toko emas"
                className="mineral-input"
              />
              <input
                value={disposalNotes}
                onChange={(e) => setDisposalNotes(e.target.value)}
                placeholder="Catatan (opsional)"
                className="mineral-input"
              />
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowDispose(false)}
                  className="btn-secondary flex-1 text-[14px]"
                >
                  Batal
                </button>
                <button type="submit" className="btn-primary flex-1 text-[14px]">
                  Simpan
                </button>
              </div>
            </form>
          )}

          {error && (
            <p className="rounded-xl bg-[var(--hematite-bg)] px-3.5 py-2.5 text-[13px] text-[var(--hematite)]">
              {error}
            </p>
          )}

          <div className="space-y-2.5 pt-1">
            {isActive && (
              <>
                <button
                  type="button"
                  onClick={() => setShowHandoff(true)}
                  className="btn-tinted flex w-full items-center justify-center gap-2 text-[15px]"
                >
                  <Send className="h-4 w-4" />
                  Bagikan / Hibahkan Catatan
                </button>
                <button
                  type="button"
                  onClick={() => setShowDispose((prev) => !prev)}
                  className="btn-primary flex w-full items-center justify-center gap-2 text-[15px]"
                >
                  <Coins className="h-4 w-4 text-[var(--titanium-warm)]" />
                  Cairkan / Catat Keluar
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => {
                if (window.confirm(`Hapus "${asset.name}" permanen?`)) {
                  void onDelete().then(onClose);
                }
              }}
              className="ios-press mineral-group flex min-h-[46px] w-full items-center justify-center gap-2 text-[15px] font-medium text-[var(--hematite)]"
            >
              <Trash2 className="h-4 w-4" />
              Hapus Aset
            </button>
          </div>
        </div>
      </div>

      {showHandoff && (
        <AssetHandoffModal
          asset={asset}
          canMarkGifted={isActive}
          onMarkGifted={onDispose}
          onClose={() => setShowHandoff(false)}
        />
      )}

      {lightboxDoc && (
        <div
          className="fixed inset-0 z-[60] flex flex-col items-center justify-center bg-black/92 p-4"
          onClick={(e) => {
            e.stopPropagation();
            setLightboxDoc(null);
          }}
        >
          <div className="mb-3 flex w-full max-w-md items-center justify-between text-white">
            <span className="text-[15px] font-medium">{lightboxDoc.label}</span>
            <button
              type="button"
              onClick={() => setLightboxDoc(null)}
              className="ios-press flex h-9 w-9 items-center justify-center rounded-full bg-white/15"
              aria-label="Tutup pratinjau"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <img
            src={lightboxDoc.url}
            alt={lightboxDoc.label}
            className="max-h-[82dvh] max-w-full rounded-2xl object-contain"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}
