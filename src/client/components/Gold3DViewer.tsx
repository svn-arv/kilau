import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import {
  Camera,
  Crop,
  Maximize2,
  RotateCcw,
  Shield,
  Sparkles,
  Sun,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import {
  buildGold3DSpec,
  getGold3DFinishLabel,
  getGold3DKindLabel,
  type Gold3DAssetLike,
  type StudioLightPreset,
} from "../../shared/gold3d";
import type { PhotoExtractionOptions } from "../lib/gold3dPhotoMath";
import { useI18n } from "../lib/i18n";
import { loadPhoto3DPrefs, PHOTO3D_PREFS_EVENT } from "../lib/photo3dPrefs";
import { Gold3DFallbackCard } from "./Gold3DFallbackCard";
import { Photo3DExtractorModal } from "./Photo3DExtractorModal";

const LazyGold3DCanvas = lazy(() => import("./Gold3DCanvas"));

const LIGHT_ORDER: StudioLightPreset[] = ["obsidian", "champagne", "gallery"];

interface Gold3DViewerProps {
  asset: Gold3DAssetLike;
  photoUrl?: string | null;
  heightClass?: string;
  onOpenShowcase?: () => void;
  className?: string;
}

export function Gold3DViewer({
  asset,
  photoUrl = null,
  heightClass = "h-[236px]",
  onOpenShowcase,
  className = "",
}: Gold3DViewerProps) {
  const { locale, pick } = useI18n();
  const spec = useMemo(() => buildGold3DSpec(asset), [asset]);

  const [showCertiCard, setShowCertiCard] = useState(spec.hasCertiCard);
  const [lightPreset, setLightPreset] = useState<StudioLightPreset>("obsidian");
  const [zoomed, setZoomed] = useState(false);
  const [resetSignal, setResetSignal] = useState(0);
  const [interacted, setInteracted] = useState(false);
  const [usePhotoModel, setUsePhotoModel] = useState(Boolean(photoUrl));
  const [photoStatus, setPhotoStatus] = useState<"cutout" | "framed" | "fallback">(
    photoUrl ? "cutout" : "fallback",
  );
  const [extractionPrefs, setExtractionPrefs] = useState<PhotoExtractionOptions | null>(
    () => loadPhoto3DPrefs(asset.id),
  );
  const [showExtractor, setShowExtractor] = useState(false);

  useEffect(() => {
    setShowCertiCard(spec.hasCertiCard);
  }, [spec.assetId, spec.hasCertiCard]);

  useEffect(() => {
    setUsePhotoModel(Boolean(photoUrl));
    setPhotoStatus(photoUrl ? "cutout" : "fallback");
    setExtractionPrefs(loadPhoto3DPrefs(spec.assetId));
  }, [spec.assetId, photoUrl]);

  useEffect(() => {
    const onPrefsChanged = () => {
      setExtractionPrefs(loadPhoto3DPrefs(spec.assetId));
    };
    window.addEventListener(PHOTO3D_PREFS_EVENT, onPrefsChanged);
    return () => window.removeEventListener(PHOTO3D_PREFS_EVENT, onPrefsChanged);
  }, [spec.assetId]);

  const kindLabel = getGold3DKindLabel(spec.kind, locale);
  const finishLabel = getGold3DFinishLabel(spec.finish, locale);

  const subtitle =
    spec.kind === "bar"
      ? `${kindLabel} · ${spec.karatText} · ${spec.engravings.weightLine}`
      : `${kindLabel} · ${spec.karatText} · ${finishLabel}`;

  const lightPresetLabels: Record<StudioLightPreset, string> = {
    obsidian: pick("Studio Obsidian", "Obsidian Studio"),
    champagne: pick("Cahaya Champagne", "Champagne Light"),
    gallery: pick("Galeri Terang", "Gallery Daylight"),
  };

  const stageGlow =
    lightPreset === "champagne"
      ? "linear-gradient(155deg, #35281c 0%, #1d1712 58%, #13100d 100%)"
      : lightPreset === "gallery"
        ? "linear-gradient(155deg, #3a3e44 0%, #24272b 56%, #181a1d 100%)"
        : undefined;

  const ariaLabel = pick(
    `Model 3D interaktif untuk ${asset.name}. Gunakan geser atau tombol panah untuk memutar 360 derajat.`,
    `Interactive 3D model of ${asset.name}. Drag or use arrow keys to rotate 360 degrees.`,
  );

  function cycleLightPreset() {
    setLightPreset((current) => {
      const idx = LIGHT_ORDER.indexOf(current);
      return LIGHT_ORDER[(idx + 1) % LIGHT_ORDER.length];
    });
  }

  return (
    <>
      <div
        className={`titanium-card relative w-full overflow-hidden rounded-[22px] ${heightClass} ${className}`}
        style={stageGlow ? { background: stageGlow } : undefined}
      >
        {/* Interactive 3D Stage */}
        <div className="relative h-full w-full">
          <Suspense
            fallback={
              <Gold3DFallbackCard
                spec={spec}
                showCertiCard={showCertiCard}
                lightPreset={lightPreset}
                photoUrl={photoUrl}
                usePhotoModel={usePhotoModel}
                loading
                ariaLabel={ariaLabel}
              />
            }
          >
            <LazyGold3DCanvas
              spec={spec}
              showCertiCard={showCertiCard}
              lightPreset={lightPreset}
              zoomed={zoomed}
              autoRotate={true}
              resetSignal={resetSignal}
              photoUrl={photoUrl}
              usePhotoModel={usePhotoModel}
              extractionPrefs={extractionPrefs}
              onPhotoReady={setPhotoStatus}
              onInteract={() => setInteracted(true)}
              ariaLabel={ariaLabel}
            />
          </Suspense>
        </div>

        {/* Top Overlay: Asset label pill & Studio Controls */}
        <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-3">
          <div className="inline-flex min-w-0 items-center gap-1.5 rounded-full border border-white/15 bg-black/40 px-2.5 py-1 backdrop-blur-md">
            <span className="rounded bg-[var(--titanium-warm)]/20 px-1.5 py-0.5 text-[10px] font-bold tracking-[0.04em] text-[var(--titanium-warm)]">
              {photoUrl && usePhotoModel && photoStatus !== "fallback"
                ? pick("FOTO 3D", "PHOTO 3D")
                : "3D"}
            </span>
            <span className="truncate text-[11px] font-medium text-[#f4f4f5]">
              {subtitle}
            </span>
          </div>

          <div className="pointer-events-auto flex shrink-0 items-center gap-1.5">
            {photoUrl && (
              <>
                <button
                  type="button"
                  onClick={() => setShowExtractor(true)}
                  aria-label={pick("Atur fokus dan ekstrak foto 3D", "Focus and extract 3D object from photo")}
                  title={pick("Fokus & Ekstrak", "Focus & Extract")}
                  className="ios-press flex h-8 w-8 items-center justify-center rounded-full border border-[var(--titanium-warm)]/45 bg-black/50 text-[var(--titanium-warm)] backdrop-blur-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--titanium-warm)]"
                >
                  <Crop className="h-3.5 w-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => setUsePhotoModel((prev) => !prev)}
                  aria-pressed={usePhotoModel}
                  aria-label={
                    usePhotoModel
                      ? pick("Beralih ke model 3D default", "Switch to default 3D model")
                      : pick("Gunakan model 3D dari foto asli", "Use 3D model from actual photo")
                  }
                  title={
                    usePhotoModel
                      ? pick("Mode Foto (ketuk untuk Default)", "Photo mode (tap for Default)")
                      : pick("Mode Default (ketuk untuk Foto)", "Default mode (tap for Photo)")
                  }
                  className={`ios-press inline-flex h-8 items-center gap-1 rounded-full border px-2.5 text-[11px] font-semibold backdrop-blur-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--titanium-warm)] ${
                    usePhotoModel
                      ? "border-[var(--titanium-warm)]/55 bg-[var(--titanium-warm)]/24 text-[var(--titanium-warm)]"
                      : "border-white/15 bg-black/40 text-white/85"
                  }`}
                >
                  {usePhotoModel ? (
                    <>
                      <Camera className="h-3 w-3" />
                      <span>{pick("Foto", "Photo")}</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-3 w-3" />
                      <span>Default</span>
                    </>
                  )}
                </button>
              </>
            )}

            {spec.hasCertiCard && (
              <button
                type="button"
                onClick={() => setShowCertiCard((prev) => !prev)}
                aria-pressed={showCertiCard}
                aria-label={
                  showCertiCard
                    ? pick("Tampilkan emas batangan tanpa CertiCard", "Show bare gold bar without CertiCard")
                    : pick("Tampilkan kemasan CertiCard", "Show sealed CertiCard sleeve")
                }
                title={
                  showCertiCard
                    ? pick("Buka CertiCard", "Hide CertiCard")
                    : pick("Pakai CertiCard", "Show CertiCard")
                }
                className={`ios-press flex h-8 w-8 items-center justify-center rounded-full border backdrop-blur-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--titanium-warm)] ${
                  showCertiCard
                    ? "border-[var(--titanium-warm)]/50 bg-[var(--titanium-warm)]/22 text-[var(--titanium-warm)]"
                    : "border-white/15 bg-black/40 text-white/85"
                }`}
              >
                <Shield className="h-3.5 w-3.5" />
              </button>
            )}

            <button
              type="button"
              onClick={cycleLightPreset}
              aria-label={pick(
                `Ubah pencahayaan studio (${lightPresetLabels[lightPreset]})`,
                `Change studio lighting (${lightPresetLabels[lightPreset]})`,
              )}
              title={lightPresetLabels[lightPreset]}
              className="ios-press flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-black/40 text-white/85 backdrop-blur-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--titanium-warm)]"
            >
              <Sun className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setZoomed((prev) => !prev)}
              aria-pressed={zoomed}
              aria-label={
                zoomed
                  ? pick("Perkecil tampilan 3D", "Zoom out 3D view")
                  : pick("Perbesar tampilan 3D", "Zoom in 3D view")
              }
              title={zoomed ? pick("Perkecil", "Zoom Out") : pick("Perbesar", "Zoom In")}
              className="ios-press flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-black/40 text-white/85 backdrop-blur-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--titanium-warm)]"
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
                setResetSignal((n) => n + 1);
              }}
              aria-label={pick("Reset sudut 3D", "Reset 3D angle")}
              title={pick("Reset", "Reset")}
              className="ios-press flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-black/40 text-white/85 backdrop-blur-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--titanium-warm)]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>

            {onOpenShowcase && (
              <button
                type="button"
                onClick={onOpenShowcase}
                aria-label={pick("Buka Galeri Brankas 3D", "Open 3D Vault Showcase")}
                title={pick("Galeri 3D", "3D Showcase")}
                className="ios-press flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-black/40 text-white/85 backdrop-blur-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--titanium-warm)]"
              >
                <Maximize2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Bottom Gesture Hint */}
        <div className="pointer-events-none absolute inset-x-0 bottom-2.5 flex items-center justify-center gap-2 px-3">
          <span
            className={`rounded-full bg-black/35 px-2.5 py-0.5 text-[10px] font-medium text-white/75 backdrop-blur-sm transition-opacity duration-300 ${
              interacted ? "opacity-0" : "opacity-100"
            }`}
          >
            {pick("Geser untuk putar 360°", "Drag to rotate 360°")}
          </span>
        </div>
      </div>

      {showExtractor && photoUrl && (
        <Photo3DExtractorModal
          assetId={asset.id}
          assetName={asset.name}
          photoUrl={photoUrl}
          onClose={() => setShowExtractor(false)}
          onSaved={(nextPrefs) => {
            setExtractionPrefs(nextPrefs);
            setUsePhotoModel(true);
          }}
        />
      )}
    </>
  );
}
