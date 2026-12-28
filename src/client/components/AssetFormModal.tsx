import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Camera, FileText, Paperclip, Trash2 } from "lucide-react";
import {
  formatGrams,
  formatIdr,
  getKaratLabelForPurity,
  getPurityPctForKarat,
  getWibDateIso,
  type BuybackBasis,
  type GoldBrand,
} from "../../shared/gold";
import {
  explainAssetValuation,
  getBrandPriceComparisons,
  type AssetCategory,
  type AssetStatus,
  type DocType,
  type GoldColor,
  type JewelryType,
  type ValuationSettings,
} from "../../shared/portfolio";
import type {
  AssetFormInput,
  FullAsset,
  PendingDocument,
  PriceSnapshotRow,
  StorageLocation,
} from "../lib/api";
import { useI18n } from "../lib/i18n";
import { formatBytes } from "../lib/image";
import {
  getBrandOptions,
  getDocTypeLabels,
  getGoldColorOptions,
  getJewelryTypeOptions,
  getPriceSourceLabels,
  KARAT_OPTIONS,
} from "../lib/labels";
import { CurrencyInput, DecimalInput } from "./FormattedInputs";
import { IosToggle } from "./IosToggle";

interface AssetFormModalProps {
  initial?: FullAsset | null;
  defaultCategory?: AssetCategory;
  locations: StorageLocation[];
  snapshots: PriceSnapshotRow[];
  ref24kBuybackIdr: number;
  settings: ValuationSettings;
  zakatEnabled?: boolean;
  onClose: () => void;
  onSave: (input: AssetFormInput) => Promise<void>;
}

const KARAT_PRESETS = KARAT_OPTIONS.filter((k) => k !== "Custom");

const LM_SERIES_PRESETS = [
  "CertiCard / CertiEye",
  "Retro",
  "Gift Series",
  "Batik",
];

const LM_DENOM_PRESETS = [0.5, 1, 2, 3, 5, 10, 25, 50, 100];

const SELECTABLE_BRANDS = new Set<string>([
  "antam",
  "ubs",
  "galeri24",
  "lotus_archi",
  "minigold",
]);

function buildInitialState(
  initial?: FullAsset | null,
  defaultCategory: AssetCategory = "logam_mulia",
): AssetFormInput {
  if (!initial) {
    const isLm = defaultCategory === "logam_mulia";
    const todayWib = getWibDateIso();
    return {
      category: defaultCategory,
      name: "",
      status: "owned",
      storageLocationId: null,
      acquiredAt: todayWib,
      purchasePriceIdr: 0,
      makingFeeIdr: 0,
      sellerName: "",
      notes: "",
      brand: "antam",
      series: "CertiCard / CertiEye",
      serialNumber: "",
      productionYear: Number(todayWib.slice(0, 4)),
      packagingIntact: true,
      jewelryType: "cincin",
      karatLabel: isLm ? "24K" : "18K",
      goldColor: "kuning",
      invoiceNumber: "",
      purityPct: isLm ? 99.9 : 75,
      grossWeightG: 1,
      netGoldWeightG: 1,
      hasReceipt: true,
      buybackBasis: "market",
      shopBuybackCutPct: null,
      shopBuybackCutIdr: null,
      isDailyWear: false,
      pendingDocuments: [],
    };
  }

  return {
    category: initial.category,
    name: initial.name,
    status: initial.status,
    storageLocationId: initial.storageLocationId,
    acquiredAt: initial.acquiredAt,
    purchasePriceIdr: initial.purchasePriceIdr,
    makingFeeIdr: initial.makingFeeIdr,
    sellerName: initial.sellerName ?? "",
    notes: initial.notes ?? "",
    brand: initial.details.brand ?? "antam",
    series: initial.details.series ?? "",
    serialNumber: initial.details.serialNumber ?? "",
    productionYear: initial.details.productionYear,
    packagingIntact: initial.details.packagingIntact,
    jewelryType: initial.details.jewelryType ?? "cincin",
    karatLabel: initial.details.karatLabel ?? "24K",
    goldColor: initial.details.goldColor ?? "kuning",
    invoiceNumber: initial.details.invoiceNumber ?? "",
    purityPct: initial.details.purityPct,
    grossWeightG: initial.details.grossWeightG,
    netGoldWeightG: initial.details.netGoldWeightG,
    hasReceipt: initial.details.hasReceipt,
    buybackBasis: initial.details.buybackBasis ?? "market",
    shopBuybackCutPct: initial.details.shopBuybackCutPct,
    shopBuybackCutIdr: initial.details.shopBuybackCutIdr ?? null,
    isDailyWear: initial.details.isDailyWear,
    pendingDocuments: [],
  };
}

export function AssetFormModal({
  initial,
  defaultCategory = "logam_mulia",
  locations,
  snapshots,
  ref24kBuybackIdr,
  settings,
  zakatEnabled = true,
  onClose,
  onSave,
}: AssetFormModalProps) {
  const { locale, pick } = useI18n();
  const brandOptions = getBrandOptions(locale);
  const docTypeLabels = getDocTypeLabels(locale);
  const goldColorOptions = getGoldColorOptions(locale);
  const jewelryTypeOptions = getJewelryTypeOptions(locale);
  const priceSourceLabels = getPriceSourceLabels(locale);

  const [initialSnapshot] = useState<string>(() =>
    JSON.stringify(buildInitialState(initial, defaultCategory)),
  );
  const [form, setForm] = useState<AssetFormInput>(() =>
    JSON.parse(initialSnapshot) as AssetFormInput,
  );
  const [kadarMode, setKadarMode] = useState<"pct" | "karat">(() => {
    if (!initial) return "karat";
    const label = initial.details.karatLabel;
    return label && label !== "Custom" && getPurityPctForKarat(label) !== undefined
      ? "karat"
      : "pct";
  });
  const [cutMode, setCutMode] = useState<"pct" | "idr">(() =>
    initial?.details.shopBuybackCutIdr !== null &&
    initial?.details.shopBuybackCutIdr !== undefined
      ? "idr"
      : "pct",
  );
  const [pendingDocs, setPendingDocs] = useState<PendingDocument[]>([]);
  const [previewUrls, setPreviewUrls] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isDirty =
    pendingDocs.length > 0 || JSON.stringify(form) !== initialSnapshot;

  function handleRequestClose() {
    if (
      isDirty &&
      !window.confirm(
        pick("Buang perubahan yang belum disimpan?", "Discard unsaved changes?"),
      )
    ) {
      return;
    }
    onClose();
  }

  useEffect(() => {
    return () => {
      Object.values(previewUrls).forEach((url) => URL.revokeObjectURL(url));
    };
  }, [previewUrls]);

  const brandComparisons = useMemo(
    () =>
      getBrandPriceComparisons(
        form.category === "logam_mulia" ? form.netGoldWeightG : 1,
        snapshots,
      ),
    [form.category, form.netGoldWeightG, snapshots],
  );

  const selectedBrandPrice = useMemo(
    () =>
      form.category === "logam_mulia"
        ? brandComparisons.find((row) => row.source === form.brand) ?? null
        : null,
    [brandComparisons, form.brand, form.category],
  );

  const liveExplanation = useMemo(
    () =>
      explainAssetValuation({
        category: form.category,
        brand: form.category === "logam_mulia" ? form.brand : null,
        purityPct: form.purityPct,
        grossWeightG: form.grossWeightG,
        netGoldWeightG: form.netGoldWeightG,
        hasReceipt: form.hasReceipt,
        buybackBasis: form.buybackBasis,
        purchasePriceIdr: form.purchasePriceIdr,
        shopBuybackCutPct: cutMode === "pct" ? form.shopBuybackCutPct : null,
        shopBuybackCutIdr: cutMode === "idr" ? form.shopBuybackCutIdr : null,
        snapshots,
        ref24kBuybackIdr,
        settings,
      }),
    [form, cutMode, snapshots, ref24kBuybackIdr, settings],
  );

  function setCategory(category: AssetCategory) {
    setForm((prev) => ({
      ...prev,
      category,
      karatLabel: category === "logam_mulia" ? "24K" : "18K",
      purityPct: category === "logam_mulia" ? 99.9 : 75,
      makingFeeIdr: category === "logam_mulia" ? 0 : prev.makingFeeIdr,
    }));
  }

  function handleKaratChange(karat: string) {
    const mapped = getPurityPctForKarat(karat);
    setForm((prev) => ({
      ...prev,
      karatLabel: karat,
      purityPct: mapped ?? prev.purityPct,
    }));
  }

  function handleKadarModeChange(nextMode: "pct" | "karat") {
    setKadarMode(nextMode);
    if (nextMode === "karat") {
      setForm((prev) => {
        const matched = getKaratLabelForPurity(prev.purityPct);
        return matched ? { ...prev, karatLabel: matched } : prev;
      });
    }
  }

  function handleCutModeChange(nextMode: "pct" | "idr") {
    setCutMode(nextMode);
    setForm((prev) => ({
      ...prev,
      shopBuybackCutPct: nextMode === "pct" ? prev.shopBuybackCutPct : null,
      shopBuybackCutIdr: nextMode === "idr" ? prev.shopBuybackCutIdr : null,
    }));
  }

  function queueFile(docType: DocType, file: File | undefined) {
    if (!file) return;
    const id = crypto.randomUUID();
    setPendingDocs((prev) => [...prev, { id, docType, file }]);
    if (file.type.startsWith("image/")) {
      const url = URL.createObjectURL(file);
      setPreviewUrls((prev) => ({ ...prev, [id]: url }));
    }
    if (docType === "receipt") {
      setForm((prev) => ({ ...prev, hasReceipt: true }));
    }
  }

  function removeQueuedFile(id: string) {
    setPendingDocs((prev) => prev.filter((item) => item.id !== id));
    setPreviewUrls((prev) => {
      const url = prev[id];
      if (url) URL.revokeObjectURL(url);
      const next = { ...prev };
      delete next[id];
      return next;
    });
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);

    if (form.netGoldWeightG <= 0 || form.grossWeightG <= 0) {
      setError(
        pick(
          "Berat emas harus lebih dari 0 gram.",
          "Gold weight must be greater than 0 grams.",
        ),
      );
      return;
    }
    if (form.netGoldWeightG > form.grossWeightG) {
      setError(
        pick(
          "Berat bersih tidak boleh melebihi berat kotor.",
          "Net weight cannot exceed gross weight.",
        ),
      );
      return;
    }
    if (form.purityPct <= 0 || form.purityPct > 100) {
      setError(
        pick(
          "Kadar harus di antara 0% sampai 100%.",
          "Purity must be between 0% and 100%.",
        ),
      );
      return;
    }

    setSaving(true);
    try {
      await onSave({
        ...form,
        shopBuybackCutPct: cutMode === "pct" ? form.shopBuybackCutPct : null,
        shopBuybackCutIdr: cutMode === "idr" ? form.shopBuybackCutIdr : null,
        pendingDocuments: pendingDocs,
      });
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : pick("Gagal menyimpan aset.", "Failed to save asset."),
      );
    } finally {
      setSaving(false);
    }
  }

  const priceDate = snapshots[0]?.priceDate;
  const formId = "karatku-asset-form";

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={handleRequestClose}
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
              onClick={handleRequestClose}
              className="ios-press min-w-[56px] text-left text-[16px] text-[var(--ink-secondary)]"
            >
              {pick("Batal", "Cancel")}
            </button>
            <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-[var(--ink)]">
              {initial
                ? pick("Edit Aset", "Edit Asset")
                : pick("Aset Baru", "New Asset")}
            </h2>
            <button
              type="submit"
              form={formId}
              disabled={saving}
              className="ios-press min-w-[56px] text-right text-[16px] font-semibold text-[var(--accent)] disabled:opacity-40"
            >
              {saving ? "..." : pick("Simpan", "Save")}
            </button>
          </div>
        </div>

        <form
          id={formId}
          onSubmit={handleSubmit}
          className="sheet-scroll flex-1 space-y-5 overflow-y-auto px-4 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] pt-4"
        >
          <div className="segmented-track grid-cols-2">
            <button
              type="button"
              data-active={form.category === "logam_mulia"}
              onClick={() => setCategory("logam_mulia")}
              className="segmented-item"
            >
              {pick("Logam Mulia", "Gold Bar")}
            </button>
            <button
              type="button"
              data-active={form.category === "perhiasan"}
              onClick={() => setCategory("perhiasan")}
              className="segmented-item"
            >
              {pick("Perhiasan Emas", "Gold Jewelry")}
            </button>
          </div>

          <section className="mineral-group space-y-3 p-4">
            <div>
              <label htmlFor="asset-name" className="group-label mb-1 block px-0.5">
                {pick("Nama Aset", "Asset Name")}
              </label>
              <input
                id="asset-name"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder={
                  form.category === "logam_mulia"
                    ? pick("Misal: Antam CertiCard 5g", "e.g. Antam CertiCard 5g")
                    : pick("Misal: Gelang rantai 18K", "e.g. 18K chain bracelet")
                }
                className="mineral-input"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="asset-net-weight"
                  className="group-label mb-1 block px-0.5"
                >
                  {form.category === "logam_mulia"
                    ? pick("Berat (g)", "Weight (g)")
                    : pick("Berat Bersih (g)", "Net Weight (g)")}
                </label>
                <DecimalInput
                  id="asset-net-weight"
                  required
                  value={form.netGoldWeightG}
                  onChange={(val) => {
                    const net = val ?? 0;
                    setForm((prev) => ({
                      ...prev,
                      netGoldWeightG: net,
                      grossWeightG:
                        prev.category === "logam_mulia" || prev.grossWeightG < net
                          ? net
                          : prev.grossWeightG,
                    }));
                  }}
                  placeholder={pick("Contoh: 3", "e.g. 3")}
                />
              </div>

              {form.category === "perhiasan" ? (
                <div>
                  <label
                    htmlFor="asset-gross-weight"
                    className="group-label mb-1 block px-0.5"
                  >
                    {pick("Berat Kotor (g)", "Gross Weight (g)")}
                  </label>
                  <DecimalInput
                    id="asset-gross-weight"
                    required
                    value={form.grossWeightG}
                    onChange={(val) =>
                      setForm({ ...form, grossWeightG: val ?? 0 })
                    }
                    placeholder={pick("Dengan batu", "With stones")}
                  />
                </div>
              ) : (
                <div>
                  <label
                    htmlFor="asset-brand"
                    className="group-label mb-1 block px-0.5"
                  >
                    {pick("Merek", "Brand")}
                  </label>
                  <select
                    id="asset-brand"
                    value={form.brand ?? "antam"}
                    onChange={(e) =>
                      setForm({ ...form, brand: e.target.value as GoldBrand })
                    }
                    className="mineral-input"
                  >
                    {brandOptions.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {form.category === "logam_mulia" && (
              <div className="no-scrollbar flex gap-1.5 overflow-x-auto pt-0.5">
                {LM_DENOM_PRESETS.map((denom) => (
                  <button
                    key={denom}
                    type="button"
                    onClick={() =>
                      setForm((prev) => ({
                        ...prev,
                        netGoldWeightG: denom,
                        grossWeightG: denom,
                      }))
                    }
                    className={`tnum ios-press shrink-0 rounded-full px-3 py-1.5 text-[12px] font-medium ${
                      form.netGoldWeightG === denom
                        ? "bg-[var(--basalt)] text-[#f4f6f4]"
                        : "bg-[var(--well)] text-[var(--ink-secondary)]"
                    }`}
                  >
                    {denom}g
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* LIVE SELL & BUYBACK PRICES PER BRAND */}
          {brandComparisons.length > 0 && (
            <section>
              <div className="mb-1.5 flex items-baseline justify-between px-4">
                <p className="group-label">
                  {form.category === "logam_mulia"
                    ? pick(
                        `Jual & Buyback (${formatGrams(form.netGoldWeightG)})`,
                        `Sell & Buyback (${formatGrams(form.netGoldWeightG)})`,
                      )
                    : pick("Acuan 24K per 1 g", "24K Reference per 1 g")}
                </p>
                {priceDate && (
                  <span className="tnum text-[11px] text-[var(--ink-tertiary)]">
                    {priceDate}
                  </span>
                )}
              </div>

              <div className="mineral-group overflow-hidden">
                {brandComparisons.map((row, idx) => {
                  const isSelected =
                    form.category === "logam_mulia" &&
                    row.source === form.brand;
                  const canSelect =
                    form.category === "logam_mulia" &&
                    SELECTABLE_BRANDS.has(row.source);

                  return (
                    <div key={row.source}>
                      <button
                        type="button"
                        disabled={!canSelect}
                        onClick={() => {
                          if (canSelect) {
                            setForm((prev) => ({
                              ...prev,
                              brand: row.source as GoldBrand,
                            }));
                          }
                        }}
                        className={`grid w-full grid-cols-[1.15fr_1fr_1fr] items-center gap-2 px-4 py-2.5 text-left transition ${
                          isSelected
                            ? "bg-[var(--accent-soft)]"
                            : canSelect
                              ? "hover:bg-[var(--surface-subtle)]"
                              : ""
                        }`}
                      >
                        <div>
                          <p className="flex items-center gap-1.5 text-[13px] font-medium text-[var(--ink)]">
                            {isSelected && (
                              <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
                            )}
                            {priceSourceLabels[row.source]}
                          </p>
                          <p className="tnum text-[11px] text-[var(--ink-tertiary)]">
                            {row.matchType === "exact"
                              ? pick("Tepat", "Exact")
                              : row.matchType === "estimated_from_1g"
                                ? pick("Est. ×1g", "Est. ×1g")
                                : pick("Per gram", "Per gram")}
                            {row.spreadPct !== null
                              ? ` · ${row.spreadPct.toFixed(1)}%`
                              : ""}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-[10px] text-[var(--ink-tertiary)]">
                            {pick("Jual", "Sell")}
                          </p>
                          <p className="tnum text-[12px] text-[var(--ink-secondary)]">
                            {row.sellValueIdr === null
                              ? "-"
                              : formatIdr(Math.round(row.sellValueIdr))}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-[10px] text-[var(--ink-tertiary)]">
                            Buyback
                          </p>
                          <p className="tnum text-[12px] font-semibold text-[var(--ink)]">
                            {formatIdr(Math.round(row.buybackValueIdr))}
                          </p>
                        </div>
                      </button>
                      {idx < brandComparisons.length - 1 && (
                        <div className="ml-4 h-px bg-[var(--sep)]" />
                      )}
                    </div>
                  );
                })}

                {form.category === "logam_mulia" &&
                  selectedBrandPrice?.sellValueIdr && (
                    <div className="flex items-center justify-between border-t border-[var(--sep)] bg-[var(--surface-subtle)] px-4 py-2.5">
                      <span className="text-[12px] text-[var(--ink-muted)]">
                        {pick("Isi modal dari", "Prefill cost from")}{" "}
                        {form.brand ? priceSourceLabels[form.brand] : ""}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setForm((prev) => ({
                            ...prev,
                            purchasePriceIdr: Math.round(
                              selectedBrandPrice.sellValueIdr ?? 0,
                            ),
                          }))
                        }
                        className="ios-press rounded-full bg-[var(--basalt)] px-3 py-1 text-[11px] font-medium text-[#f4f6f4]"
                      >
                        {pick("Pakai Harga Jual", "Use Sell Price")}
                      </button>
                    </div>
                  )}

                {form.category === "perhiasan" && (
                  <div className="flex items-center justify-between gap-2 border-t border-[var(--sep)] bg-[var(--basalt)] px-4 py-2.5 text-[12px] text-[#f4f6f4]">
                    <span className="text-[var(--titanium-muted)]">
                      {form.buybackBasis === "invoice"
                        ? pick("Basis nota toko", "Shop invoice basis")
                        : pick(
                            `Basis pasar (${liveExplanation.pureGrams.toFixed(2)}g murni)`,
                            `Market basis (${liveExplanation.pureGrams.toFixed(2)}g pure)`,
                          )}
                      {pick(" · pot. ", " · cut ")}
                      {cutMode === "idr" && form.shopBuybackCutIdr !== null
                        ? formatIdr(form.shopBuybackCutIdr)
                        : `${liveExplanation.cutPctApplied}%`}
                    </span>
                    <span className="tnum shrink-0 font-semibold text-[var(--titanium-warm)]">
                      {formatIdr(Math.round(liveExplanation.estimatedBuybackIdr))}
                    </span>
                  </div>
                )}
              </div>
            </section>
          )}

          {/* Category specs */}
          <section>
            <p className="group-label mb-1.5 px-4">
              {form.category === "logam_mulia"
                ? pick("Detail Kepingan", "Bar Details")
                : pick("Detail Perhiasan & Buyback", "Jewelry & Buyback Details")}
            </p>
            <div className="mineral-group space-y-3 p-4">
              {form.category === "logam_mulia" ? (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="group-label mb-1 block px-0.5">
                        {pick("Seri", "Series")}
                      </label>
                      <input
                        list="lm-series"
                        value={form.series ?? ""}
                        onChange={(e) =>
                          setForm({ ...form, series: e.target.value })
                        }
                        placeholder="CertiCard"
                        className="mineral-input"
                      />
                      <datalist id="lm-series">
                        {LM_SERIES_PRESETS.map((s) => (
                          <option key={s} value={s} />
                        ))}
                      </datalist>
                    </div>
                    <div>
                      <label className="group-label mb-1 block px-0.5">
                        {pick("Tahun", "Year")}
                      </label>
                      <DecimalInput
                        allowEmpty
                        value={form.productionYear}
                        onChange={(val) =>
                          setForm({
                            ...form,
                            productionYear: val ? Math.round(val) : null,
                          })
                        }
                        placeholder="2026"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="group-label mb-1 block px-0.5">
                      {pick("Nomor Seri (Opsional)", "Serial Number (Optional)")}
                    </label>
                    <input
                      value={form.serialNumber ?? ""}
                      onChange={(e) =>
                        setForm({ ...form, serialNumber: e.target.value })
                      }
                      placeholder={pick(
                        "Tertera di belakang CertiCard",
                        "Printed on the back of CertiCard",
                      )}
                      className="mineral-input font-mono-code"
                    />
                  </div>
                  <div className="flex items-center justify-between border-t border-[var(--sep)] pt-3">
                    <span className="text-[14px] text-[var(--ink)]">
                      {pick("Kemasan CertiCard utuh", "Packaging intact")}
                    </span>
                    <IosToggle
                      checked={form.packagingIntact}
                      ariaLabel={pick(
                        "Kemasan CertiCard utuh",
                        "CertiCard packaging intact",
                      )}
                      onChange={(checked) =>
                        setForm({ ...form, packagingIntact: checked })
                      }
                    />
                  </div>
                </>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="group-label mb-1 block px-0.5">
                        {pick("Jenis", "Type")}
                      </label>
                      <select
                        value={form.jewelryType ?? "cincin"}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            jewelryType: e.target.value as JewelryType,
                          })
                        }
                        className="mineral-input"
                      >
                        {jewelryTypeOptions.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="group-label mb-1 block px-0.5">
                        Status
                      </label>
                      <select
                        value={form.status}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            status: e.target.value as AssetStatus,
                          })
                        }
                        className="mineral-input"
                      >
                        <option value="owned">{pick("Dimiliki", "Owned")}</option>
                        <option value="pawned">{pick("Digadai", "Pawned")}</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <p className="group-label mb-1.5 px-0.5">
                      {pick("Warna Emas", "Gold Color")}
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      {goldColorOptions.map((opt) => {
                        const active = form.goldColor === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() =>
                              setForm({
                                ...form,
                                goldColor: opt.value as GoldColor,
                              })
                            }
                            className={`ios-press flex min-h-[40px] items-center gap-2 rounded-xl px-3 text-[13px] transition ${
                              active
                                ? "bg-[var(--basalt)] font-medium text-[#f4f6f4]"
                                : "bg-[var(--well)] text-[var(--ink-secondary)]"
                            }`}
                          >
                            <span
                              className="h-3 w-3 rounded-full border border-black/15"
                              style={{ backgroundColor: opt.swatch }}
                            />
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Buyback Basis: Market vs Store Invoice */}
                  <div className="border-t border-[var(--sep)] pt-3">
                    <p className="group-label mb-1.5 px-0.5">
                      {pick("Dasar Hitung Buyback", "Buyback Calculation Basis")}
                    </p>
                    <div className="segmented-track grid-cols-2">
                      {(
                        [
                          ["market", pick("Harga Pasar 24K", "24K Market Price")],
                          ["invoice", pick("Harga Nota Toko", "Shop Invoice Price")],
                        ] as const
                      ).map(([basis, label]) => (
                        <button
                          key={basis}
                          type="button"
                          data-active={form.buybackBasis === basis}
                          onClick={() =>
                            setForm({
                              ...form,
                              buybackBasis: basis as BuybackBasis,
                            })
                          }
                          className="segmented-item"
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                    <p className="mt-1.5 px-0.5 text-[11px] text-[var(--ink-muted)]">
                      {form.buybackBasis === "invoice"
                        ? pick(
                            "Buyback mengikuti harga beli di surat toko dikurangi potongan.",
                            "Buyback follows the original receipt price minus the shop haircut.",
                          )
                        : pick(
                            "Buyback mengikuti berat bersih × kadar × harga acuan 24K hari ini.",
                            "Buyback follows net weight × purity × today's 24K reference rate.",
                          )}
                    </p>
                  </div>

                  {/* Purity (% or Karat) & Shop Cut (% or Rp) */}
                  <div className="grid grid-cols-2 items-start gap-3">
                    <div>
                      <label className="group-label mb-1 block px-0.5">
                        {pick("Kadar", "Purity")} (
                        {kadarMode === "pct" ? "%" : pick("Karat", "Karat")})
                      </label>
                      {kadarMode === "pct" ? (
                        <DecimalInput
                          required
                          value={form.purityPct}
                          onChange={(val) => {
                            const nextPct = val ?? 0;
                            setForm((prev) => ({
                              ...prev,
                              purityPct: nextPct,
                              karatLabel:
                                getKaratLabelForPurity(nextPct) ?? "Custom",
                            }));
                          }}
                          placeholder="75"
                        />
                      ) : (
                        <select
                          value={
                            form.karatLabel &&
                            KARAT_PRESETS.includes(
                              form.karatLabel as (typeof KARAT_PRESETS)[number],
                            )
                              ? form.karatLabel
                              : "Custom"
                          }
                          onChange={(e) => handleKaratChange(e.target.value)}
                          className="mineral-input"
                        >
                          {KARAT_PRESETS.map((k) => (
                            <option key={k} value={k}>
                              {k} ({getPurityPctForKarat(k)}%)
                            </option>
                          ))}
                          {(!form.karatLabel ||
                            !KARAT_PRESETS.includes(
                              form.karatLabel as (typeof KARAT_PRESETS)[number],
                            )) && (
                            <option value="Custom">
                              Custom ({form.purityPct}%)
                            </option>
                          )}
                        </select>
                      )}
                      <div className="segmented-track mt-1.5 grid-cols-2">
                        <button
                          type="button"
                          data-active={kadarMode === "pct"}
                          onClick={() => handleKadarModeChange("pct")}
                          className="segmented-item"
                        >
                          %
                        </button>
                        <button
                          type="button"
                          data-active={kadarMode === "karat"}
                          onClick={() => handleKadarModeChange("karat")}
                          className="segmented-item"
                        >
                          Karat
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="group-label mb-1 block px-0.5">
                        {pick("Pot. Toko", "Shop Cut")} (
                        {cutMode === "pct" ? "%" : "Rp"})
                      </label>
                      {cutMode === "pct" ? (
                        <DecimalInput
                          allowEmpty
                          value={form.shopBuybackCutPct}
                          onChange={(val) =>
                            setForm({ ...form, shopBuybackCutPct: val })
                          }
                          placeholder={`Default ${settings.defaultJewelryCutPct}%`}
                        />
                      ) : (
                        <CurrencyInput
                          allowEmpty
                          value={form.shopBuybackCutIdr}
                          onChange={(val) =>
                            setForm({ ...form, shopBuybackCutIdr: val })
                          }
                          placeholder={pick("Misal: 50.000", "e.g. 50.000")}
                        />
                      )}
                      <div className="segmented-track mt-1.5 grid-cols-2">
                        <button
                          type="button"
                          data-active={cutMode === "pct"}
                          onClick={() => handleCutModeChange("pct")}
                          className="segmented-item"
                        >
                          %
                        </button>
                        <button
                          type="button"
                          data-active={cutMode === "idr"}
                          onClick={() => handleCutModeChange("idr")}
                          className="segmented-item"
                        >
                          Rp
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2.5 border-t border-[var(--sep)] pt-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[14px] text-[var(--ink)]">
                        {pick("Memiliki surat toko", "Has shop receipt")}
                      </span>
                      <IosToggle
                        checked={form.hasReceipt}
                        ariaLabel={pick("Memiliki surat toko", "Has shop receipt")}
                        onChange={(checked) =>
                          setForm({ ...form, hasReceipt: checked })
                        }
                      />
                    </div>
                    {!form.hasReceipt &&
                      (form.shopBuybackCutPct !== null ||
                        form.shopBuybackCutIdr !== null) && (
                        <p className="rounded-xl bg-[var(--hematite-bg)] px-3 py-2 text-[12px] text-[var(--hematite)]">
                          {pick(
                            "Tanpa surat toko, potongan khusus item diabaikan dan default tanpa surat diterapkan.",
                            "Without a receipt, item-specific cuts are ignored and the default no-receipt haircut applies.",
                          )}
                        </p>
                      )}
                    {zakatEnabled && (
                      <div className="flex items-center justify-between">
                        <span className="text-[14px] text-[var(--ink)]">
                          {pick(
                            "Dipakai sehari-hari (Zakat)",
                            "Worn daily (Zakat)",
                          )}
                        </span>
                        <IosToggle
                          checked={form.isDailyWear}
                          ariaLabel={pick("Dipakai sehari-hari", "Worn daily")}
                          onChange={(checked) =>
                            setForm({ ...form, isDailyWear: checked })
                          }
                        />
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </section>

          {/* Purchase info */}
          <section>
            <p className="group-label mb-1.5 px-4">
              {pick("Pembelian & Lokasi", "Purchase & Location")}
            </p>
            <div className="mineral-group space-y-3 p-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="group-label mb-1 block px-0.5">
                    {pick("Harga Beli (Rp)", "Purchase Price (Rp)")}
                  </label>
                  <CurrencyInput
                    required
                    value={form.purchasePriceIdr}
                    onChange={(val) =>
                      setForm({ ...form, purchasePriceIdr: val ?? 0 })
                    }
                    placeholder="2.000.000"
                  />
                </div>
                {form.category === "perhiasan" ? (
                  <div>
                    <label className="group-label mb-1 block px-0.5">
                      {pick("Ongkos Bikin (Rp)", "Making Fee (Rp)")}
                    </label>
                    <CurrencyInput
                      value={form.makingFeeIdr}
                      onChange={(val) =>
                        setForm({ ...form, makingFeeIdr: val ?? 0 })
                      }
                      placeholder="0"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="group-label mb-1 block px-0.5">
                      {pick("Tanggal Beli", "Purchase Date")}
                    </label>
                    <input
                      type="date"
                      required
                      value={form.acquiredAt}
                      onChange={(e) =>
                        setForm({ ...form, acquiredAt: e.target.value })
                      }
                      className="mineral-input tnum"
                    />
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                {form.category === "perhiasan" && (
                  <div>
                    <label className="group-label mb-1 block px-0.5">
                      {pick("Tanggal Beli", "Purchase Date")}
                    </label>
                    <input
                      type="date"
                      required
                      value={form.acquiredAt}
                      onChange={(e) =>
                        setForm({ ...form, acquiredAt: e.target.value })
                      }
                      className="mineral-input tnum"
                    />
                  </div>
                )}
                <div>
                  <label className="group-label mb-1 block px-0.5">
                    {pick("No. Surat", "Invoice No.")}
                  </label>
                  <input
                    value={form.invoiceNumber ?? ""}
                    onChange={(e) =>
                      setForm({ ...form, invoiceNumber: e.target.value })
                    }
                    placeholder="INV-2026-01"
                    className="mineral-input font-mono-code"
                  />
                </div>
                {form.category === "logam_mulia" && (
                  <div>
                    <label className="group-label mb-1 block px-0.5">
                      Status
                    </label>
                    <select
                      value={form.status}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          status: e.target.value as AssetStatus,
                        })
                      }
                      className="mineral-input"
                    >
                      <option value="owned">{pick("Dimiliki", "Owned")}</option>
                      <option value="pawned">{pick("Digadai", "Pawned")}</option>
                    </select>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="group-label mb-1 block px-0.5">
                    {pick("Lokasi Simpan", "Storage Location")}
                  </label>
                  <select
                    value={form.storageLocationId ?? ""}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        storageLocationId: e.target.value || null,
                      })
                    }
                    className="mineral-input"
                  >
                    <option value="">
                      {pick("Belum dipilih", "Not selected")}
                    </option>
                    {locations.map((loc) => (
                      <option key={loc.id} value={loc.id}>
                        {loc.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="group-label mb-1 block px-0.5">
                    {pick("Toko / Penjual", "Shop / Seller")}
                  </label>
                  <input
                    value={form.sellerName ?? ""}
                    onChange={(e) =>
                      setForm({ ...form, sellerName: e.target.value })
                    }
                    placeholder={pick("Butik / toko emas", "Boutique / gold shop")}
                    className="mineral-input"
                  />
                </div>
              </div>
            </div>
          </section>

          {/* Embedded Surat & Photo Picker */}
          <section>
            <div className="mb-1.5 flex items-baseline justify-between px-4">
              <p className="group-label">
                {pick("Lampiran Surat & Foto", "Receipts & Photos")}
              </p>
              {initial && initial.documents.length > 0 && (
                <span className="tnum text-[11px] text-[var(--ink-tertiary)]">
                  {initial.documents.length}{" "}
                  {pick("tersimpan", "saved")}
                </span>
              )}
            </div>
            <div className="mineral-group space-y-2.5 p-4">
              <div className="grid grid-cols-3 gap-2">
                {(["receipt", "item_photo", "certificate"] as const).map(
                  (type) => (
                    <label
                      key={type}
                      className="ios-press flex min-h-[60px] cursor-pointer flex-col items-center justify-center gap-1 rounded-xl bg-[var(--well)] px-2 text-center text-[12px] font-medium text-[var(--ink-secondary)]"
                    >
                      <Paperclip className="h-4 w-4 text-[var(--accent)]" />
                      <span>
                        {type === "receipt"
                          ? pick("Surat", "Receipt")
                          : type === "item_photo"
                            ? pick("Foto", "Photo")
                            : pick("Sertifikat", "Certificate")}
                      </span>
                      <input
                        type="file"
                        accept="image/*,application/pdf"
                        className="hidden"
                        onChange={(e) => {
                          queueFile(type, e.target.files?.[0]);
                          e.target.value = "";
                        }}
                      />
                    </label>
                  ),
                )}
              </div>

              <label className="btn-tinted flex cursor-pointer items-center justify-center gap-2 text-[14px]">
                <Camera className="h-4 w-4" />
                {pick(
                  "Ambil foto surat dengan kamera",
                  "Capture receipt with camera",
                )}
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => {
                    queueFile("receipt", e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
              </label>

              {pendingDocs.length > 0 && (
                <ul className="divide-y divide-[var(--sep)] border-t border-[var(--sep)] pt-1">
                  {pendingDocs.map((item) => {
                    const thumb = previewUrls[item.id];
                    return (
                      <li
                        key={item.id}
                        className="flex items-center gap-3 py-2 text-[13px]"
                      >
                        {thumb ? (
                          <img
                            src={thumb}
                            alt={item.file.name}
                            className="h-10 w-10 shrink-0 rounded-lg object-cover"
                          />
                        ) : (
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[var(--well)]">
                            <FileText className="h-4 w-4 text-[var(--accent)]" />
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium text-[var(--ink)]">
                            {docTypeLabels[item.docType]}
                          </p>
                          <p className="tnum truncate text-[11px] text-[var(--ink-muted)]">
                            {item.file.name} &middot;{" "}
                            {formatBytes(item.file.size)}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeQueuedFile(item.id)}
                          className="ios-press flex h-8 w-8 items-center justify-center rounded-full text-[var(--hematite)] hover:bg-[var(--hematite-bg)]"
                          aria-label={pick("Hapus lampiran", "Remove attachment")}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </section>

          <section>
            <p className="group-label mb-1.5 px-4">
              {pick("Catatan", "Notes")}
            </p>
            <div className="mineral-group p-3.5">
              <textarea
                rows={2}
                value={form.notes ?? ""}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                placeholder={pick(
                  "Catatan tambahan (tanpa alamat rumah)",
                  "Extra notes (avoid home addresses)",
                )}
                className="mineral-input"
              />
            </div>
          </section>

          {error && (
            <p className="rounded-xl bg-[var(--hematite-bg)] px-3.5 py-2.5 text-[13px] text-[var(--hematite)]">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={saving}
            className="btn-primary w-full text-[15px]"
          >
            {saving
              ? pendingDocs.length > 0
                ? pick("Menyimpan & mengunggah...", "Saving & uploading...")
                : pick("Menyimpan...", "Saving...")
              : pendingDocs.length > 0
                ? pick(
                    `Simpan Aset (${pendingDocs.length} Lampiran)`,
                    `Save Asset (${pendingDocs.length} File(s))`,
                  )
                : pick("Simpan Aset", "Save Asset")}
          </button>
        </form>
      </div>
    </div>
  );
}
