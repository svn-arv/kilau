import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Box,
  Camera,
  ChevronLeft,
  ChevronRight,
  Compass,
  Crop,
  Layers,
  LayoutGrid,
  RotateCcw,
  Sun,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { formatGrams, formatIdr } from "../../shared/gold";
import {
  buildGold3DSpec,
  getGold3DKindLabel,
  type StudioLightPreset,
} from "../../shared/gold3d";
import {
  estimateAssetBuybackIdr,
  type ValuationSettings,
} from "../../shared/portfolio";
import type { FullAsset, PriceSnapshotRow, StorageLocation } from "../lib/api";
import { useI18n } from "../lib/i18n";
import { getBrandLabels, getStatusLabels } from "../lib/labels";
import { useAssetPhotos } from "../lib/useAssetPhotos";
import { Gold3DBoxFallback } from "./Gold3DBoxFallback";
import { Gold3DViewer } from "./Gold3DViewer";
import { Photo3DExtractorModal } from "./Photo3DExtractorModal";

const LazyVaultJewelryBoxCanvas = lazy(
  () => import("./VaultJewelryBoxCanvas"),
);

const LIGHT_ORDER: StudioLightPreset[] = ["obsidian", "champagne", "gallery"];
const MAX_ITEMS_PER_TRAY = 24;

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
  const photoUrlsByAssetId = useAssetPhotos(assets);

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

  const [showcaseMode, setShowcaseMode] = useState<"box" | "carousel">("box");
  const [activeIndex, setActiveIndex] = useState(initialIndex);
  const [trayIndex, setTrayIndex] = useState(
    Math.floor(initialIndex / MAX_ITEMS_PER_TRAY),
  );
  const [statusAnnouncement, setStatusAnnouncement] = useState("");

  // Jewelry box controls
  const [lightPreset, setLightPreset] = useState<StudioLightPreset>("obsidian");
  const [topDown, setTopDown] = useState(false);
  const [showLid, setShowLid] = useState(true);
  const [zoomed, setZoomed] = useState(false);
  const [resetSignal, setResetSignal] = useState(0);
  const [boxInteracted, setBoxInteracted] = useState(false);
  const [showBoxExtractor, setShowBoxExtractor] = useState(false);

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

  const trayCount = Math.max(1, Math.ceil(assets.length / MAX_ITEMS_PER_TRAY));
  const safeTrayIndex = Math.min(trayIndex, trayCount - 1);
  const trayAssets = useMemo(() => {
    const start = safeTrayIndex * MAX_ITEMS_PER_TRAY;
    return assets.slice(start, start + MAX_ITEMS_PER_TRAY);
  }, [assets, safeTrayIndex]);

  const selectAssetById = useCallback(
    (assetId: string) => {
      const idx = assets.findIndex((a) => a.id === assetId);
      if (idx < 0) return;
      setActiveIndex(idx);
      settledIndexRef.current = idx;
      setTrayIndex(Math.floor(idx / MAX_ITEMS_PER_TRAY));
    },
    [assets],
  );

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
      const effectiveBehavior: ScrollBehavior = prefersReducedMotion
        ? "auto"
        : behavior;

      const targetLeft =
        el.offsetLeft - (track.clientWidth - el.offsetWidth) / 2;
      pendingTargetRef.current = clamped;
      pendingStartScrollLeftRef.current = track.scrollLeft;
      setActiveIndex(clamped);

      if (typeof track.scrollTo === "function") {
        track.scrollTo({
          left: Math.max(0, targetLeft),
          behavior: effectiveBehavior,
        });
      } else {
        track.scrollLeft = Math.max(0, targetLeft);
      }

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

  // Sync to initialAssetId or when assets list changes
  useEffect(() => {
    const nextIdx = initialAssetId
      ? Math.max(0, assets.findIndex((a) => a.id === initialAssetId))
      : Math.min(activeIndex, Math.max(0, assets.length - 1));
    setActiveIndex(nextIdx);
    settledIndexRef.current = nextIdx;
    setTrayIndex(Math.floor(nextIdx / MAX_ITEMS_PER_TRAY));

    const track = trackRef.current;
    const el = track?.children[nextIdx] as HTMLElement | undefined;
    if (track && el) {
      const left = Math.max(
        0,
        el.offsetLeft - (track.clientWidth - el.offsetWidth) / 2,
      );
      track.scrollLeft = left;
    }
    hasMountedRef.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialAssetId, assets.length]);

  // Sync carousel track scroll when switching into Carousel mode
  useEffect(() => {
    if (showcaseMode !== "carousel") return;
    const track = trackRef.current;
    const el = track?.children[safeActiveIndex] as HTMLElement | undefined;
    if (track && el) {
      const left = Math.max(
        0,
        el.offsetLeft - (track.clientWidth - el.offsetWidth) / 2,
      );
      track.scrollLeft = left;
    }
  }, [showcaseMode, safeActiveIndex]);

  useEffect(() => {
    if (showcaseMode !== "carousel") return;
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

    const hasScrollEnd =
      typeof window !== "undefined" && "onscrollend" in window;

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
  }, [showcaseMode, assets, getNearestSlideIndex, pick]);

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

  function cycleLightPreset() {
    setLightPreset((current) => {
      const idx = LIGHT_ORDER.indexOf(current);
      return LIGHT_ORDER[(idx + 1) % LIGHT_ORDER.length];
    });
  }

  if (!activeAsset) return null;

  const activeValueIdr = activeAsset.disposal
    ? activeAsset.disposal.salePriceIdr
    : estimateAssetBuybackIdr(
        activeAsset,
        snapshots,
        ref24kBuybackIdr,
        valuationSettings,
      );
  const activeHasReceiptDoc = activeAsset.documents.some(
    (doc) => doc.doc_type === "receipt",
  );
  const activeNeedsReceipt =
    activeAsset.details.hasReceipt && !activeHasReceiptDoc;
  const activeLocName = activeAsset.storageLocationId
    ? locationMap.get(activeAsset.storageLocationId) ??
      pick("Lokasi tersimpan", "Saved location")
    : pick("Belum ada lokasi", "No location set");
  const activeHasPhoto = Boolean(photoUrlsByAssetId[activeAsset.id]);

  const lightPresetLabels: Record<StudioLightPreset, string> = {
    obsidian: pick("Studio Obsidian", "Obsidian Studio"),
    champagne: pick("Cahaya Champagne", "Champagne Light"),
    gallery: pick("Galeri Terang", "Gallery Daylight"),
  };

  const boxStageGlow =
    lightPreset === "champagne"
      ? "linear-gradient(155deg, #35281c 0%, #1d1712 58%, #13100d 100%)"
      : lightPreset === "gallery"
        ? "linear-gradient(155deg, #3a3e44 0%, #24272b 56%, #181a1d 100%)"
        : undefined;

  const boxAriaLabel = pick(
    `Kotak perhiasan 3D berisi ${trayAssets.length} item emas. Geser untuk memutar atau ketuk item untuk memilih.`,
    `Open 3D jewelry box displaying ${trayAssets.length} gold pieces. Drag to orbit or tap any piece to select.`,
  );

  return (
    <div className="space-y-3">
      {/* Showcase Mode Switch: Open Jewelry Box vs 1-by-1 Carousel */}
      <div
        className="segmented-track grid-cols-2"
        role="group"
        aria-label={pick("Mode galeri 3D", "3D showcase mode")}
      >
        <button
          type="button"
          data-active={showcaseMode === "box"}
          aria-pressed={showcaseMode === "box"}
          onClick={() => setShowcaseMode("box")}
          className="segmented-item inline-flex items-center justify-center gap-1.5"
        >
          <LayoutGrid className="h-3.5 w-3.5" />
          {pick("Kotak Brankas", "Jewelry Box")}
        </button>
        <button
          type="button"
          data-active={showcaseMode === "carousel"}
          aria-pressed={showcaseMode === "carousel"}
          onClick={() => setShowcaseMode("carousel")}
          className="segmented-item inline-flex items-center justify-center gap-1.5"
        >
          <Compass className="h-3.5 w-3.5" />
          {pick("Satu per Satu", "Carousel")}
        </button>
      </div>

      {showcaseMode === "box" ? (
        <div className="space-y-3">
          {/* Open 3D Velvet Jewelry Box Stage */}
          <div
            className="titanium-card relative h-[308px] w-full overflow-hidden rounded-[22px] sm:h-[348px]"
            style={boxStageGlow ? { background: boxStageGlow } : undefined}
          >
            <Suspense
              fallback={
                <Gold3DBoxFallback
                  assets={trayAssets}
                  photoUrlsByAssetId={photoUrlsByAssetId}
                  selectedAssetId={activeAsset.id}
                  onSelectAssetId={selectAssetById}
                  loading
                />
              }
            >
              <LazyVaultJewelryBoxCanvas
                assets={trayAssets}
                photoUrlsByAssetId={photoUrlsByAssetId}
                selectedAssetId={activeAsset.id}
                onSelectAssetId={selectAssetById}
                lightPreset={lightPreset}
                topDown={topDown}
                showLid={showLid}
                zoomed={zoomed}
                resetSignal={resetSignal}
                onInteract={() => setBoxInteracted(true)}
                ariaLabel={boxAriaLabel}
              />
            </Suspense>

            {/* Overlay Controls */}
            <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-3">
              <div className="pointer-events-auto inline-flex min-w-0 items-center gap-1.5 rounded-full border border-white/15 bg-black/45 px-2.5 py-1 backdrop-blur-md">
                <span className="rounded bg-[var(--titanium-warm)]/20 px-1.5 py-0.5 text-[10px] font-bold tracking-[0.04em] text-[var(--titanium-warm)]">
                  3D
                </span>
                <span className="tnum truncate text-[11px] font-medium text-[#f4f4f5]">
                  {trayAssets.length}{" "}
                  {pick("item di kotak", trayAssets.length === 1 ? "piece in box" : "pieces in box")}
                </span>
                {trayCount > 1 && (
                  <span className="ml-1 inline-flex items-center gap-0.5 border-l border-white/20 pl-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setTrayIndex((t) => (t - 1 + trayCount) % trayCount)
                      }
                      aria-label={pick("Baki sebelumnya", "Previous tray")}
                      className="rounded p-0.5 text-white/80 hover:text-white"
                    >
                      <ChevronLeft className="h-3 w-3" />
                    </button>
                    <span className="tnum text-[10px] text-white/85">
                      {safeTrayIndex + 1}/{trayCount}
                    </span>
                    <button
                      type="button"
                      onClick={() => setTrayIndex((t) => (t + 1) % trayCount)}
                      aria-label={pick("Baki berikutnya", "Next tray")}
                      className="rounded p-0.5 text-white/80 hover:text-white"
                    >
                      <ChevronRight className="h-3 w-3" />
                    </button>
                  </span>
                )}
              </div>

              <div className="pointer-events-auto flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setTopDown((prev) => !prev)}
                  aria-pressed={topDown}
                  aria-label={
                    topDown
                      ? pick("Tampilan sudut 3/4", "Switch to 3/4 angle view")
                      : pick("Tampilan dari atas", "Switch to top-down view")
                  }
                  title={
                    topDown
                      ? pick("Sudut 3/4", "3/4 View")
                      : pick("Dari Atas", "Top-Down")
                  }
                  className={`ios-press flex h-8 w-8 items-center justify-center rounded-full border backdrop-blur-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--titanium-warm)] ${
                    topDown
                      ? "border-[var(--titanium-warm)]/50 bg-[var(--titanium-warm)]/22 text-[var(--titanium-warm)]"
                      : "border-white/15 bg-black/45 text-white/85"
                  }`}
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => setShowLid((prev) => !prev)}
                  aria-pressed={showLid}
                  aria-label={
                    showLid
                      ? pick("Sembunyikan tutup kotak", "Hide box lid")
                      : pick("Tampilkan tutup kotak", "Show box lid")
                  }
                  title={
                    showLid
                      ? pick("Tutup Kotak", "Hide Lid")
                      : pick("Tampilkan Tutup", "Show Lid")
                  }
                  className={`ios-press flex h-8 w-8 items-center justify-center rounded-full border backdrop-blur-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--titanium-warm)] ${
                    showLid
                      ? "border-[var(--titanium-warm)]/50 bg-[var(--titanium-warm)]/22 text-[var(--titanium-warm)]"
                      : "border-white/15 bg-black/45 text-white/85"
                  }`}
                >
                  <Layers className="h-3.5 w-3.5" />
                </button>

                <button
                  type="button"
                  onClick={cycleLightPreset}
                  aria-label={pick(
                    `Ubah pencahayaan studio (${lightPresetLabels[lightPreset]})`,
                    `Change studio lighting (${lightPresetLabels[lightPreset]})`,
                  )}
                  title={lightPresetLabels[lightPreset]}
                  className="ios-press flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-black/45 text-white/85 backdrop-blur-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--titanium-warm)]"
                >
                  <Sun className="h-3.5 w-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => setZoomed((prev) => !prev)}
                  aria-pressed={zoomed}
                  aria-label={
                    zoomed
                      ? pick("Perkecil kotak 3D", "Zoom out jewelry box")
                      : pick("Fokus ke item terpilih", "Focus on selected piece")
                  }
                  title={
                    zoomed ? pick("Perkecil", "Overview") : pick("Fokus", "Focus")
                  }
                  className="ios-press flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-black/45 text-white/85 backdrop-blur-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--titanium-warm)]"
                >
                  {zoomed ? (
                    <ZoomOut className="h-3.5 w-3.5" />
                  ) : (
                    <ZoomIn className="h-3.5 w-3.5" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setZoomed(false);
                    setTopDown(false);
                    setResetSignal((n) => n + 1);
                  }}
                  aria-label={pick("Reset sudut kotak 3D", "Reset 3D box view")}
                  title={pick("Reset", "Reset")}
                  className="ios-press flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-black/45 text-white/85 backdrop-blur-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--titanium-warm)]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="pointer-events-none absolute inset-x-0 bottom-2.5 flex justify-center px-3">
              <span
                className={`rounded-full bg-black/40 px-2.5 py-0.5 text-[10px] font-medium text-white/80 backdrop-blur-sm transition-opacity duration-300 ${
                  boxInteracted ? "opacity-0" : "opacity-100"
                }`}
              >
                {pick(
                  "Geser untuk putar kotak · Ketuk emas untuk memilih",
                  "Drag to orbit box · Tap any piece to inspect",
                )}
              </span>
            </div>
          </div>

          {/* Selected Piece Summary Card */}
          <div className="mineral-group p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <p className="truncate text-[17px] font-semibold tracking-[-0.02em] text-[var(--ink)]">
                    {activeAsset.name}
                  </p>
                  {activeHasPhoto && (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--accent)]">
                      <Camera className="h-2.5 w-2.5" />
                      {pick("Dari Foto", "From Photo")}
                    </span>
                  )}
                </div>
                <p className="tnum mt-0.5 text-[12px] text-[var(--ink-muted)]">
                  {activeAsset.category === "logam_mulia" &&
                  activeAsset.details.brand
                    ? brandLabels[activeAsset.details.brand]
                    : activeAsset.details.karatLabel ??
                      `${activeAsset.details.purityPct}%`}
                  {" · "}
                  {formatGrams(activeAsset.details.netGoldWeightG)}
                  {" · "}
                  {activeLocName}
                </p>
              </div>
              <span className="shrink-0 rounded-full bg-[var(--well)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--ink-secondary)]">
                {statusLabels[activeAsset.status]}
              </span>
            </div>

            <div className="mt-3.5 flex flex-wrap items-end justify-between gap-3 border-t border-[var(--sep)] pt-3">
              <div>
                <p className="text-[11px] font-medium text-[var(--ink-tertiary)]">
                  {activeAsset.disposal
                    ? pick("Harga Jual Aktual", "Actual Sale Price")
                    : pick("Estimasi Buyback", "Estimated Buyback")}
                </p>
                <p
                  className={`tnum mt-0.5 text-[19px] font-semibold tracking-[-0.02em] text-[var(--ink)] ${privacyBlur}`}
                >
                  {formatIdr(Math.round(activeValueIdr))}
                </p>
                {(activeHasReceiptDoc || activeNeedsReceipt) && (
                  <p
                    className={`mt-0.5 flex items-center gap-1.5 text-[11px] ${
                      activeHasReceiptDoc
                        ? "text-[var(--malachite)]"
                        : "text-[var(--hematite)]"
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        activeHasReceiptDoc
                          ? "bg-[var(--malachite)]"
                          : "bg-[var(--hematite)]"
                      }`}
                    />
                    {activeHasReceiptDoc
                      ? pick("Surat tersimpan", "Receipt archived")
                      : pick("Surat belum diunggah", "Receipt missing")}
                  </p>
                )}
              </div>

              <div className="flex shrink-0 items-center gap-2">
                {activeHasPhoto && (
                  <button
                    type="button"
                    onClick={() => setShowBoxExtractor(true)}
                    aria-label={pick("Atur fokus dan ekstrak foto 3D", "Focus and extract 3D object from photo")}
                    title={pick("Fokus & Ekstrak", "Focus & Extract")}
                    className="btn-secondary inline-flex items-center justify-center px-2.5 text-[13px]"
                  >
                    <Crop className="h-3.5 w-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowcaseMode("carousel")}
                  className="btn-secondary inline-flex items-center gap-1.5 px-3 text-[13px]"
                >
                  <Box className="h-3.5 w-3.5" />
                  {pick("Putar 360°", "Inspect 360°")}
                </button>
                <button
                  type="button"
                  onClick={() => onSelectAsset(activeAsset.id)}
                  className="btn-tinted px-3.5 text-[13px]"
                >
                  {pick("Lihat Detail", "View Details")}
                </button>
              </div>
            </div>
          </div>

          {showBoxExtractor && activeHasPhoto && (
            <Photo3DExtractorModal
              assetId={activeAsset.id}
              assetName={activeAsset.name}
              photoUrl={photoUrlsByAssetId[activeAsset.id]}
              onClose={() => setShowBoxExtractor(false)}
            />
          )}

          {/* Accessible Horizontal Tray Selector Strip */}
          {assets.length > 1 && (
            <div
              role="listbox"
              aria-label={pick("Pilih item di kotak", "Select item in box")}
              className="no-scrollbar flex gap-2 overflow-x-auto pb-0.5"
            >
              {assets.map((asset) => {
                const isSelected = asset.id === activeAsset.id;
                const spec = buildGold3DSpec(asset);
                const photoUrl = photoUrlsByAssetId[asset.id];
                return (
                  <button
                    key={asset.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => selectAssetById(asset.id)}
                    className={`ios-press flex shrink-0 items-center gap-2 rounded-full border px-2.5 py-1.5 text-left text-[12px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] ${
                      isSelected
                        ? "border-[var(--accent)]/40 bg-[var(--accent-soft)] text-[var(--accent)]"
                        : "border-[var(--sep)] bg-[var(--surface)] text-[var(--ink-secondary)]"
                    }`}
                  >
                    {photoUrl ? (
                      <img
                        src={photoUrl}
                        alt=""
                        className="h-5 w-5 rounded-full object-cover"
                      />
                    ) : (
                      <span
                        className="h-3.5 w-3.5 rounded-full border border-black/10"
                        style={{ backgroundColor: spec.primaryHex }}
                      />
                    )}
                    <span className="max-w-[116px] truncate">{asset.name}</span>
                    <span className="tnum text-[10px] opacity-75">
                      {getGold3DKindLabel(spec.kind, locale)}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {/* Persistent single WebGL stage for 1-by-1 360° inspection */}
          <Gold3DViewer
            asset={activeAsset}
            photoUrl={photoUrlsByAssetId[activeAsset.id] ?? null}
            heightClass="h-[268px] sm:h-[304px]"
          />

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
                const needsReceipt =
                  asset.details.hasReceipt && !hasReceiptDoc;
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
                          {asset.category === "logam_mulia" &&
                          asset.details.brand
                            ? brandLabels[asset.details.brand]
                            : asset.details.karatLabel ??
                              `${asset.details.purityPct}%`}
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

            <p className="sr-only" role="status" aria-live="polite">
              {statusAnnouncement}
            </p>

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
      )}
    </div>
  );
}
