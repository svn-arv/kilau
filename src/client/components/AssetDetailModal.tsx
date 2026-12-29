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
import { useI18n } from "../lib/i18n";
import {
  deleteGuestAssetDocument,
  getLocalDocumentUrl,
  GUEST_USER_ID,
  isLocalStoragePath,
  uploadGuestAssetDocument,
} from "../lib/localVault";
import { isPdfPath } from "../lib/image";
import {
  getBrandLabels,
  getCategoryLabels,
  getDisposalLabels,
  getDocTypeLabels,
  getGoldColorLabels,
  getGoldColorOptions,
  getJewelryTypeLabels,
  getStatusLabels,
} from "../lib/labels";
import { findPrimaryItemPhotoDoc } from "../lib/useAssetPhotos";
import { AssetHandoffModal } from "./AssetHandoffModal";
import { CurrencyInput } from "./FormattedInputs";
import { Gold3DViewer } from "./Gold3DViewer";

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
  onOpen3DShowcase?: (assetId: string) => void;
}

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
  onOpen3DShowcase,
}: AssetDetailModalProps) {
  const { locale, pick } = useI18n();
  const brandLabels = getBrandLabels(locale);
  const categoryLabels = getCategoryLabels(locale);
  const disposalLabels = getDisposalLabels(locale);
  const docTypeLabels = getDocTypeLabels(locale);
  const goldColorLabels = getGoldColorLabels(locale);
  const goldColorOptions = getGoldColorOptions(locale);
  const jewelryTypeLabels = getJewelryTypeLabels(locale);
  const statusLabels = getStatusLabels(locale);

  const MODE_LABELS: Record<ValuationExplanation["mode"], string> = {
    lm_exact: pick("Pecahan tepat merek", "Exact brand denomination"),
    lm_brand_gram: pick("Harga per gram merek", "Brand per-gram rate"),
    lm_ref_fallback: pick("Fallback harga acuan 24K", "24K reference fallback"),
    jewelry: pick("Harga pasar emas 24K", "24K market melt value"),
    jewelry_invoice: pick("Harga nota toko", "Shop invoice value"),
  };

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
    pick("Belum ditentukan", "Unassigned");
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
  const colorSwatch = goldColorOptions.find(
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
      setError(
        err instanceof Error
          ? err.message
          : pick("Gagal unggah dokumen.", "Failed to upload document."),
      );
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
      setError(
        err instanceof Error
          ? err.message
          : pick("Gagal hapus dokumen.", "Failed to delete document."),
      );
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
      setError(
        err instanceof Error
          ? err.message
          : pick("Gagal mencatat keluar.", "Failed to record disposal."),
      );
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
              {pick("Tutup", "Close")}
            </button>
            <p className="truncate px-2 text-[15px] font-semibold tracking-[-0.015em] text-[var(--ink)]">
              {categoryLabels[asset.category]}
            </p>
            <button
              type="button"
              onClick={onEdit}
              className="ios-press min-w-[52px] text-right text-[16px] font-semibold text-[var(--accent)]"
            >
              {pick("Edit", "Edit")}
            </button>
          </div>
        </div>

        <div className="sheet-scroll flex-1 space-y-5 overflow-y-auto px-4 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] pt-4">
          <div>
            <h2 className="px-0.5 text-[24px] font-semibold leading-tight tracking-[-0.025em] text-[var(--ink)]">
              {asset.name}
            </h2>
            <p className="mt-0.5 px-0.5 text-[13px] text-[var(--ink-muted)]">
              {statusLabels[asset.status]} &middot; {locationName}
            </p>

            <Gold3DViewer
              asset={asset}
              photoUrl={(() => {
                const photoDoc = findPrimaryItemPhotoDoc(asset);
                return photoDoc ? signedUrls[photoDoc.id] || null : null;
              })()}
              heightClass="h-[224px]"
              className="mt-3"
              onOpenShowcase={
                onOpen3DShowcase
                  ? () => {
                      onClose();
                      onOpen3DShowcase(asset.id);
                    }
                  : undefined
              }
            />

            <div className="titanium-card mt-3 rounded-[22px] p-5">
              <div className="relative">
                <p className="text-[12px] font-medium text-[var(--titanium-muted)]">
                  {asset.disposal
                    ? pick("Harga Jual Aktual", "Actual Sale Price")
                    : pick("Estimasi Buyback", "Estimated Buyback")}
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
                      {pick("Total Modal", "Total Cost Basis")}
                    </p>
                    <p
                      className={`tnum mt-0.5 text-[13px] font-medium text-[#eceeea] ${privacyBlur}`}
                    >
                      {formatIdr(totalCost)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-[var(--titanium-muted)]">
                      {asset.disposal
                        ? pick("Realisasi P&L", "Realized P&L")
                        : pick("Potensi P&L", "Unrealized P&L")}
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
            <p className="group-label mb-1.5 px-4">
              {pick("Rincian Valuasi", "Valuation Breakdown")}
            </p>
            <dl className="mineral-group overflow-hidden text-[14px]">
              <div className="flex items-center justify-between px-4 py-3">
                <dt className="text-[var(--ink-muted)]">
                  {pick("Dasar hitung", "Basis")}
                </dt>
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
                          ? pick("Harga nota toko", "Shop invoice price")
                          : pick(
                              "Nilai emas sebelum potongan",
                              "Gold value before haircut",
                            )}
                      </dt>
                      <dd className={`tnum text-[var(--ink)] ${privacyBlur}`}>
                        {formatIdr(Math.round(explanation.grossMetalValueIdr))}
                      </dd>
                    </div>
                    <p className="tnum mt-0.5 text-[11px] text-[var(--ink-tertiary)]">
                      {explanation.mode === "jewelry_invoice"
                        ? pick(
                            "Mengikuti nominal beli yang tertera pada surat toko",
                            "Based on the purchase price printed on the shop receipt",
                          )
                        : `${formatGrams(asset.details.netGoldWeightG)} × ${asset.details.purityPct}% × ${privacyBlur ? "••••" : formatIdr(explanation.ref24kBuybackIdr)}`}
                    </p>
                  </div>
                  <div className="ml-4 h-px bg-[var(--sep)]" />
                  <div className="flex items-center justify-between px-4 py-3">
                    <dt className="text-[var(--ink-muted)]">
                      {pick("Potongan", "Haircut")}{" "}
                      {asset.details.hasReceipt
                        ? pick("(surat toko)", "(with receipt)")
                        : pick("(tanpa surat)", "(no receipt)")}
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
                          {pick(
                            "Ongkos bikin (tidak kembali)",
                            "Making fee (non-refundable)",
                          )}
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
                        {pick("Setara murni 24K", "Pure 24K equivalent")}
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
                            {pick("Harga jual hari ini", "Today's sell price")}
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
                {pick(
                  <>
                    Selisih cukup besar karena dihitung dari harga pasar 24K. Jika
                    toko membeli kembali dari harga nota, ketuk{" "}
                    <strong>Edit</strong> lalu pilih{" "}
                    <strong>Harga Nota Toko</strong>.
                  </>,
                  <>
                    Large gap because this uses the 24K market rate. If your shop
                    buys back based on the original receipt, tap{" "}
                    <strong>Edit</strong> and pick{" "}
                    <strong>Shop Invoice Price</strong>.
                  </>,
                )}
              </p>
            )}
          </section>

          <section>
            <p className="group-label mb-1.5 px-4">
              {pick("Spesifikasi", "Specifications")}
            </p>
            <dl className="mineral-group overflow-hidden text-[14px]">
              <div className="flex items-center justify-between px-4 py-3">
                <dt className="text-[var(--ink-muted)]">
                  {pick("Berat bersih", "Net weight")}
                </dt>
                <dd className="tnum text-[var(--ink)]">
                  {formatGrams(asset.details.netGoldWeightG)}
                </dd>
              </div>
              {asset.category === "perhiasan" && (
                <>
                  <div className="ml-4 h-px bg-[var(--sep)]" />
                  <div className="flex items-center justify-between px-4 py-3">
                    <dt className="text-[var(--ink-muted)]">
                      {pick("Berat kotor", "Gross weight")}
                    </dt>
                    <dd className="tnum text-[var(--ink)]">
                      {formatGrams(asset.details.grossWeightG)}
                    </dd>
                  </div>
                </>
              )}
              <div className="ml-4 h-px bg-[var(--sep)]" />
              <div className="flex items-center justify-between px-4 py-3">
                <dt className="text-[var(--ink-muted)]">
                  {pick("Kadar", "Purity")}
                </dt>
                <dd className="tnum text-[var(--ink)]">
                  {asset.details.karatLabel ?? "Custom"} (
                  {asset.details.purityPct}%)
                </dd>
              </div>
              <div className="ml-4 h-px bg-[var(--sep)]" />
              <div className="flex items-center justify-between px-4 py-3">
                <dt className="text-[var(--ink-muted)]">
                  {pick("Setara 24K", "24K equivalent")}
                </dt>
                <dd className="tnum text-[var(--ink)]">
                  {formatGrams(pureGrams)}
                </dd>
              </div>
              <div className="ml-4 h-px bg-[var(--sep)]" />
              <div className="flex items-center justify-between px-4 py-3">
                <dt className="text-[var(--ink-muted)]">
                  {pick("Tanggal beli", "Acquired date")}
                </dt>
                <dd className="tnum text-[var(--ink)]">{asset.acquiredAt}</dd>
              </div>
              {asset.category === "logam_mulia" && asset.details.brand && (
                <>
                  <div className="ml-4 h-px bg-[var(--sep)]" />
                  <div className="flex items-center justify-between px-4 py-3">
                    <dt className="text-[var(--ink-muted)]">
                      {pick("Merek", "Brand")}
                    </dt>
                    <dd className="text-[var(--ink)]">
                      {brandLabels[asset.details.brand]}
                    </dd>
                  </div>
                </>
              )}
              {asset.category === "logam_mulia" && asset.details.series && (
                <>
                  <div className="ml-4 h-px bg-[var(--sep)]" />
                  <div className="flex items-center justify-between px-4 py-3">
                    <dt className="text-[var(--ink-muted)]">
                      {pick("Seri", "Series")}
                    </dt>
                    <dd className="text-[var(--ink)]">{asset.details.series}</dd>
                  </div>
                </>
              )}
              {asset.category === "logam_mulia" && asset.details.productionYear && (
                <>
                  <div className="ml-4 h-px bg-[var(--sep)]" />
                  <div className="flex items-center justify-between px-4 py-3">
                    <dt className="text-[var(--ink-muted)]">
                      {pick("Tahun cetak", "Mint year")}
                    </dt>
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
                    <dt className="text-[var(--ink-muted)]">
                      {pick("Kemasan", "Packaging")}
                    </dt>
                    <dd className="text-[var(--ink)]">
                      {asset.details.packagingIntact
                        ? pick("Utuh", "Intact")
                        : pick("Terbuka", "Opened")}
                    </dd>
                  </div>
                </>
              )}
              {asset.details.serialNumber && (
                <>
                  <div className="ml-4 h-px bg-[var(--sep)]" />
                  <div className="flex items-center justify-between px-4 py-3">
                    <dt className="text-[var(--ink-muted)]">
                      {pick("No. seri", "Serial no.")}
                    </dt>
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
                    <dt className="text-[var(--ink-muted)]">
                      {pick("Jenis", "Type")}
                    </dt>
                    <dd className="text-[var(--ink)]">
                      {jewelryTypeLabels[asset.details.jewelryType]}
                    </dd>
                  </div>
                </>
              )}
              {asset.category === "perhiasan" && asset.details.goldColor && (
                <>
                  <div className="ml-4 h-px bg-[var(--sep)]" />
                  <div className="flex items-center justify-between px-4 py-3">
                    <dt className="text-[var(--ink-muted)]">
                      {pick("Warna", "Color")}
                    </dt>
                    <dd className="flex items-center gap-1.5 text-[var(--ink)]">
                      <span
                        className="h-3 w-3 rounded-full border border-black/15"
                        style={{ backgroundColor: colorSwatch }}
                      />
                      {goldColorLabels[asset.details.goldColor]}
                    </dd>
                  </div>
                </>
              )}
              {asset.details.invoiceNumber && (
                <>
                  <div className="ml-4 h-px bg-[var(--sep)]" />
                  <div className="flex items-center justify-between px-4 py-3">
                    <dt className="text-[var(--ink-muted)]">
                      {pick("No. surat", "Invoice no.")}
                    </dt>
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
                    <dt className="text-[var(--ink-muted)]">
                      {pick("Toko", "Shop")}
                    </dt>
                    <dd className="text-[var(--ink)]">{asset.sellerName}</dd>
                  </div>
                </>
              )}
              {asset.notes && (
                <>
                  <div className="ml-4 h-px bg-[var(--sep)]" />
                  <div className="px-4 py-3">
                    <dt className="text-[12px] text-[var(--ink-muted)]">
                      {pick("Catatan", "Notes")}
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
              <p className="group-label">
                {pick("Brankas Surat & Foto", "Receipts & Photos Vault")}
              </p>
              <span className="tnum text-[11px] text-[var(--ink-tertiary)]">
                {asset.documents.length}{" "}
                {pick("arsip", asset.documents.length === 1 ? "file" : "files")}
              </span>
            </div>

            <div className="mineral-group space-y-3 p-4">
              {missingReceiptFile && (
                <p className="rounded-xl bg-[var(--hematite-bg)] px-3 py-2 text-[12px] text-[var(--hematite)]">
                  {pick(
                    "Surat toko ditandai ada, tetapi fotonya belum diunggah.",
                    "Marked as having a receipt, but no photo is uploaded yet.",
                  )}
                </p>
              )}

              <div className="flex gap-2">
                <select
                  value={docType}
                  onChange={(e) => setDocType(e.target.value as DocType)}
                  className="mineral-input !w-auto max-w-[152px] !pl-3 text-[13px]"
                >
                  {(Object.keys(docTypeLabels) as DocType[]).map((key) => (
                    <option key={key} value={key}>
                      {docTypeLabels[key]}
                    </option>
                  ))}
                </select>
                <label className="btn-primary flex flex-1 cursor-pointer items-center justify-center gap-1.5 px-3 text-[13px]">
                  <Upload className="h-3.5 w-3.5" />
                  {uploading
                    ? pick("Mengunggah...", "Uploading...")
                    : pick("Unggah", "Upload")}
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
                  title={pick(
                    "Ambil foto dengan kamera",
                    "Take photo with camera",
                  )}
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
                      docTypeLabels[doc.doc_type as DocType] ?? doc.doc_type;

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
                              {isPdf ? "PDF" : pick("Memuat...", "Loading...")}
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
                                aria-label={pick("Buka file asli", "Open original file")}
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                              </a>
                            )}
                            <button
                              type="button"
                              onClick={() => void handleDeleteDoc(doc)}
                              className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--hematite)] hover:bg-[var(--hematite-bg)]"
                              aria-label={pick("Hapus dokumen", "Delete document")}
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
                {pick("Cairkan / Catat Aset Keluar", "Cash Out / Record Exit")}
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
                  {(Object.keys(disposalLabels) as DisposalType[]).map((key) => (
                    <option key={key} value={key}>
                      {disposalLabels[key]}
                    </option>
                  ))}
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
                placeholder={pick(
                  "Harga jual aktual (Rp)",
                  "Actual sale price (Rp)",
                )}
              />
              <input
                value={buyerName}
                onChange={(e) => setBuyerName(e.target.value)}
                placeholder={pick("Pembeli / toko emas", "Buyer / gold shop")}
                className="mineral-input"
              />
              <input
                value={disposalNotes}
                onChange={(e) => setDisposalNotes(e.target.value)}
                placeholder={pick("Catatan (opsional)", "Notes (optional)")}
                className="mineral-input"
              />
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowDispose(false)}
                  className="btn-secondary flex-1 text-[14px]"
                >
                  {pick("Batal", "Cancel")}
                </button>
                <button type="submit" className="btn-primary flex-1 text-[14px]">
                  {pick("Simpan", "Save")}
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
                  {pick("Bagikan / Hibahkan Catatan", "Share / Gift Record")}
                </button>
                <button
                  type="button"
                  onClick={() => setShowDispose((prev) => !prev)}
                  className="btn-primary flex w-full items-center justify-center gap-2 text-[15px]"
                >
                  <Coins className="h-4 w-4 text-[var(--titanium-warm)]" />
                  {pick("Cairkan / Catat Keluar", "Cash Out / Record Exit")}
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => {
                if (
                  window.confirm(
                    pick(
                      `Hapus "${asset.name}" permanen?`,
                      `Permanently delete "${asset.name}"?`,
                    ),
                  )
                ) {
                  void onDelete().then(onClose);
                }
              }}
              className="ios-press mineral-group flex min-h-[46px] w-full items-center justify-center gap-2 text-[15px] font-medium text-[var(--hematite)]"
            >
              <Trash2 className="h-4 w-4" />
              {pick("Hapus Aset", "Delete Asset")}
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
              aria-label={pick("Tutup pratinjau", "Close preview")}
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
