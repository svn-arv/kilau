import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { formatGrams, formatIdr } from "../../shared/gold";
import {
  estimateAssetBuybackIdr,
  type ValuationSettings,
} from "../../shared/portfolio";
import type { FullAsset, PriceSnapshotRow, StorageLocation } from "../lib/api";
import { useI18n } from "../lib/i18n";
import { getBrandLabels, getStatusLabels } from "../lib/labels";
import { Gold3DViewer } from "./Gold3DViewer";

interface Vault3DShowcaseProps {
  assets: FullAsset[];
  initialAssetId?: string | null;
  locations: StorageLocation[];
  snapshots: PriceSnapshotRow[];
  ref24kBuybackIdr: number;
  valuationSettings: ValuationSettings;
  privacyBlur: string;
  onSelectAsset: (assetId: string) => void;
}

export function Vault3DShowcase({
  assets,
  initialAssetId = null,
  locations,
  snapshots,
  ref24kBuybackIdr,
  valuationSettings,
  privacyBlur,
  onSelectAsset,
}: Vault3DShowcaseProps) {
  const { locale, pick } = useI18n();
  const brandLabels = getBrandLabels(locale);
  const statusLabels = getStatusLabels(locale);

  const locationMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const loc of locations) {
      map.set(loc.id, loc.name);
    }
    return map;
  }, [locations]);

  const initialIndex = useMemo(() => {
    if (!initialAssetId) return 0;
    const found = assets.findIndex((a) => a.id === initialAssetId);
    return found >= 0 ? found : 0;
  }, [assets, initialAssetId]);

  const [activeIndex, setActiveIndex] = useState(initialIndex);
  const [statusAnnouncement, setStatusAnnouncement] = useState("");

  const trackRef = useRef<HTMLDivElement | null>(null);
  const settledIndexRef = useRef(initialIndex);
  const pendingTargetRef = useRef<number | null>(null);
  const pendingStartScrollLeftRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const fallbackTimerRef = useRef<number | null>(null);
  const hasMountedRef = useRef(false);

  const safeActiveIndex =
    assets.length === 0 ? 0 : Math.min(activeIndex, assets.length - 1);
  const activeAsset = assets[safeActiveIndex] ?? null;

  const getNearestSlideIndex = useCallback((): number => {
    const track = trackRef.current;
    if (!track || assets.length === 0) return 0;
    const slides = track.children;
    if (slides.length === 0) return 0;
    const trackCenter = track.scrollLeft + track.clientWidth / 2;
    let bestIdx = 0;
    let bestDist = Number.POSITIVE_INFINITY;
    for (let i = 0; i < slides.length; i++) {
      const el = slides[i] as HTMLElement;
      const slideCenter = el.offsetLeft + el.offsetWidth / 2;
      const dist = Math.abs(slideCenter - trackCenter);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    }
    return Math.min(bestIdx, assets.length - 1);
  }, [assets.length]);

  const scrollToSlide = useCallback(
    (targetIdx: number, behavior: ScrollBehavior = "smooth") => {
      const track = trackRef.current;
      if (!track || assets.length === 0) return;
      const clamped = ((targetIdx % assets.length) + assets.length) % assets.length;
      const el = track.children[clamped] as HTMLElement | undefined;
      if (!el) return;

      const prefersReducedMotion =
        typeof window !== "undefined" &&
        typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const effectiveBehavior: ScrollBehavior = prefersReducedMotion ? "auto" : behavior;

      const targetLeft =
        el.offsetLeft - (track.clientWidth - el.offsetWidth) / 2;
      pendingTargetRef.current = clamped;
      pendingStartScrollLeftRef.current = track.scrollLeft;
      setActiveIndex(clamped);

      if (typeof track.scrollTo === "function") {
        track.scrollTo({ left: Math.max(0, targetLeft), behavior: effectiveBehavior });
      } else {
        track.scrollLeft = Math.max(0, targetLeft);
      }

      // If no movement occurs (e.g. happy-dom or already snapped), settle immediately
      if (
        effectiveBehavior === "auto" ||
        typeof window === "undefined" ||
        !("onscrollend" in window) ||
        Math.abs(track.scrollLeft - Math.max(0, targetLeft)) < 1
      ) {
        settledIndexRef.current = clamped;
        pendingTargetRef.current = null;
        pendingStartScrollLeftRef.current = null;
        const asset = assets[clamped];
        if (asset && hasMountedRef.current) {
          setStatusAnnouncement(
            pick(
              `Aset ${clamped + 1} dari ${assets.length}: ${asset.name}`,
              `Asset ${clamped + 1} of ${assets.length}: ${asset.name}`,
            ),
          );
        }
      }
    },
    [assets, pick],
  );

  // Sync to initialAssetId when it changes or when assets shrink
  useEffect(() => {
    const nextIdx = initialAssetId
      ? Math.max(0, assets.findIndex((a) => a.id === initialAssetId))
      : Math.min(activeIndex, Math.max(0, assets.length - 1));
    setActiveIndex(nextIdx);
    settledIndexRef.current = nextIdx;

    const track = trackRef.current;
    const el = track?.children[nextIdx] as HTMLElement | undefined;
    if (track && el) {
      const left = Math.max(0, el.offsetLeft - (track.clientWidth - el.offsetWidth) / 2);
      track.scrollLeft = left;
    }
    hasMountedRef.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialAssetId, assets.length]);

  useEffect(() => {
    const track = trackRef.current;
    if (!track || assets.length <= 1) return;

    const handleSettle = () => {
      if (
        pendingTargetRef.current !== null &&
        pendingStartScrollLeftRef.current !== null &&
        Math.abs(track.scrollLeft - pendingStartScrollLeftRef.current) < 1
      ) {
        return;
      }

      const idx = pendingTargetRef.current ?? getNearestSlideIndex();
      pendingTargetRef.current = null;
      pendingStartScrollLeftRef.current = null;

      setActiveIndex(idx);
      if (idx !== settledIndexRef.current) {
        settledIndexRef.current = idx;
        const asset = assets[idx];
        if (asset) {
          setStatusAnnouncement(
            pick(
              `Aset ${idx + 1} dari ${assets.length}: ${asset.name}`,
              `Asset ${idx + 1} of ${assets.length}: ${asset.name}`,
            ),
          );
        }
      }
    };

    const hasScrollEnd = typeof window !== "undefined" && "onscrollend" in window;

    const onScroll = () => {
      if (pendingTargetRef.current === null) {
        if (rafRef.current === null) {
          rafRef.current = window.requestAnimationFrame(() => {
            rafRef.current = null;
            const nearest = getNearestSlideIndex();
            setActiveIndex((prev) => (prev === nearest ? prev : nearest));
          });
        }
      }

      if (!hasScrollEnd) {
        if (fallbackTimerRef.current !== null) {
          window.clearTimeout(fallbackTimerRef.current);
        }
        fallbackTimerRef.current = window.setTimeout(() => {
          fallbackTimerRef.current = null;
          handleSettle();
        }, 140);
      }
    };

    track.addEventListener("scroll", onScroll, { passive: true });
    if (hasScrollEnd) {
      track.addEventListener("scrollend", handleSettle);
    }

    return () => {
      track.removeEventListener("scroll", onScroll);
      if (hasScrollEnd) {
        track.removeEventListener("scrollend", handleSettle);
      }
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      if (fallbackTimerRef.current !== null) {
        window.clearTimeout(fallbackTimerRef.current);
        fallbackTimerRef.current = null;
      }
    };
  }, [assets, getNearestSlideIndex, pick]);

  function handlePrev() {
    if (assets.length <= 1) return;
    const base = pendingTargetRef.current ?? safeActiveIndex;
    scrollToSlide(base - 1);
  }

  function handleNext() {
    if (assets.length <= 1) return;
    const base = pendingTargetRef.current ?? safeActiveIndex;
    scrollToSlide(base + 1);
  }

  if (!activeAsset) return null;

  return (
    <div className="space-y-3">
      {/* Persistent single WebGL stage for all vault items */}
      <Gold3DViewer asset={activeAsset} heightClass="h-[268px] sm:h-[304px]" />

      {/* Accessible native scroll-snap carousel */}
      <section
        role="region"
        aria-roledescription="carousel"
        aria-label={pick("Galeri Brankas 3D", "3D Vault Showcase")}
        className="space-y-2.5"
      >
        {assets.length > 1 && (
          <div className="flex items-center justify-between px-0.5">
            <button
              type="button"
              onClick={handlePrev}
              aria-label={pick("Aset sebelumnya", "Previous asset")}
              className="ios-press flex h-9 w-9 items-center justify-center rounded-full border border-[var(--sep)] bg-[var(--surface)] text-[var(--ink-secondary)] shadow-xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <span className="tnum text-[12px] font-semibold text-[var(--ink-muted)]">
              {safeActiveIndex + 1} / {assets.length}
            </span>

            <button
              type="button"
              onClick={handleNext}
              aria-label={pick("Aset berikutnya", "Next asset")}
              className="ios-press flex h-9 w-9 items-center justify-center rounded-full border border-[var(--sep)] bg-[var(--surface)] text-[var(--ink-secondary)] shadow-xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        )}

        <div
          ref={trackRef}
          tabIndex={0}
          role="group"
          aria-label={pick("Daftar kartu aset 3D", "3D asset cards")}
          className="vault-carousel-track no-scrollbar flex gap-3 overflow-x-auto outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
        >
          {assets.map((asset, idx) => {
            const valueIdr = asset.disposal
              ? asset.disposal.salePriceIdr
              : estimateAssetBuybackIdr(
                  asset,
                  snapshots,
                  ref24kBuybackIdr,
                  valuationSettings,
                );
            const hasReceiptDoc = asset.documents.some(
              (doc) => doc.doc_type === "receipt",
            );
            const needsReceipt = asset.details.hasReceipt && !hasReceiptDoc;
            const locName = asset.storageLocationId
              ? locationMap.get(asset.storageLocationId) ??
                pick("Lokasi tersimpan", "Saved location")
              : pick("Belum ada lokasi", "No location set");

            return (
              <div
                key={asset.id}
                role="group"
                aria-roledescription="slide"
                aria-label={`${idx + 1} ${pick("dari", "of")} ${assets.length}`}
                className="mineral-group shrink-0 basis-full snap-center p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-[17px] font-semibold tracking-[-0.02em] text-[var(--ink)]">
                      {asset.name}
                    </p>
                    <p className="tnum mt-0.5 text-[12px] text-[var(--ink-muted)]">
                      {asset.category === "logam_mulia" && asset.details.brand
                        ? brandLabels[asset.details.brand]
                        : asset.details.karatLabel ?? `${asset.details.purityPct}%`}
                      {" · "}
                      {formatGrams(asset.details.netGoldWeightG)}
                      {" · "}
                      {locName}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full bg-[var(--well)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--ink-secondary)]">
                    {statusLabels[asset.status]}
                  </span>
                </div>

                <div className="mt-3.5 flex items-end justify-between gap-3 border-t border-[var(--sep)] pt-3">
                  <div>
                    <p className="text-[11px] font-medium text-[var(--ink-tertiary)]">
                      {asset.disposal
                        ? pick("Harga Jual Aktual", "Actual Sale Price")
                        : pick("Estimasi Buyback", "Estimated Buyback")}
                    </p>
                    <p
                      className={`tnum mt-0.5 text-[19px] font-semibold tracking-[-0.02em] text-[var(--ink)] ${privacyBlur}`}
                    >
                      {formatIdr(Math.round(valueIdr))}
                    </p>
                    {(hasReceiptDoc || needsReceipt) && (
                      <p
                        className={`mt-0.5 flex items-center gap-1.5 text-[11px] ${
                          hasReceiptDoc
                            ? "text-[var(--malachite)]"
                            : "text-[var(--hematite)]"
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            hasReceiptDoc
                              ? "bg-[var(--malachite)]"
                              : "bg-[var(--hematite)]"
                          }`}
                        />
                        {hasReceiptDoc
                          ? pick("Surat tersimpan", "Receipt archived")
                          : pick("Surat belum diunggah", "Receipt missing")}
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectAsset(asset.id)}
                    className="btn-tinted shrink-0 px-3.5 text-[13px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
                  >
                    {pick("Lihat Detail", "View Details")}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Visually hidden polite live region announcing settled slide changes */}
        <p className="sr-only" role="status" aria-live="polite">
          {statusAnnouncement}
        </p>

        {/* Marker dots with >= 28x28px target size & non-color active indicator */}
        {assets.length > 1 && (
          <nav
            aria-label={pick("Pilih aset", "Choose an asset")}
            className="no-scrollbar flex items-center justify-start gap-0.5 overflow-x-auto px-1 sm:justify-center"
          >
            {assets.map((asset, idx) => {
              const isActive = idx === safeActiveIndex;
              return (
                <button
                  key={asset.id}
                  type="button"
                  onClick={() => scrollToSlide(idx)}
                  aria-current={isActive ? "true" : undefined}
                  aria-label={pick(
                    `Buka aset ${idx + 1}: ${asset.name}`,
                    `Go to asset ${idx + 1}: ${asset.name}`,
                  )}
                  className="flex min-h-[28px] min-w-[28px] shrink-0 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--accent)]"
                >
                  <span
                    className={`block h-1.5 rounded-full transition-all duration-200 ${
                      isActive
                        ? "w-5 bg-[var(--accent)]"
                        : "w-1.5 bg-[var(--ink-tertiary)]/55"
                    }`}
                  />
                </button>
              );
            })}
          </nav>
        )}
      </section>
    </div>
  );
}
