import { useState, type PointerEvent } from "react";
import type { Gold3DSpec, StudioLightPreset } from "../../shared/gold3d";
import { useI18n } from "../lib/i18n";

interface Gold3DFallbackCardProps {
  spec: Gold3DSpec;
  showCertiCard: boolean;
  lightPreset: StudioLightPreset;
  photoUrl?: string | null;
  usePhotoModel?: boolean;
  loading?: boolean;
  ariaLabel: string;
}

export function Gold3DFallbackCard({
  spec,
  showCertiCard,
  lightPreset,
  photoUrl = null,
  usePhotoModel = true,
  loading = false,
  ariaLabel,
}: Gold3DFallbackCardProps) {
  const { pick } = useI18n();
  const [tilt, setTilt] = useState({ x: -6, y: 12 });

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const nx = (event.clientX - rect.left) / rect.width - 0.5;
    const ny = (event.clientY - rect.top) / rect.height - 0.5;
    setTilt({ x: -ny * 20, y: nx * 24 });
  }

  function handlePointerLeave() {
    setTilt({ x: -6, y: 12 });
  }

  const stageBg =
    lightPreset === "champagne"
      ? "radial-gradient(circle at 50% 30%, rgba(245,199,89,0.22), transparent 64%)"
      : lightPreset === "gallery"
        ? "radial-gradient(circle at 50% 30%, rgba(244,244,245,0.24), transparent 64%)"
        : "radial-gradient(circle at 50% 30%, rgba(228,180,173,0.18), transparent 64%)";

  const showCardFrame = spec.kind === "bar" && spec.hasCertiCard && showCertiCard;

  return (
    <div
      role="img"
      aria-label={ariaLabel}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className="flex h-full w-full items-center justify-center overflow-hidden [perspective:900px]"
      style={{ backgroundImage: stageBg }}
    >
      <div
        className="transition-transform duration-300 ease-out"
        style={{
          transform: `rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)`,
          transformStyle: "preserve-3d",
        }}
      >
        {photoUrl && usePhotoModel ? (
          <div
            className="relative h-[168px] w-[142px] overflow-hidden rounded-[16px] border-[3px] p-1.5 shadow-2xl"
            style={{
              background: `linear-gradient(145deg, ${spec.secondaryHex} 0%, ${spec.primaryHex} 55%, #a87b2d 100%)`,
              borderColor: "rgba(255,248,220,0.65)",
            }}
          >
            <div className="relative h-full w-full overflow-hidden rounded-[11px] bg-black/25">
              <img
                src={photoUrl}
                alt={spec.name}
                className="h-full w-full object-cover"
              />
            </div>
          </div>
        ) : spec.kind === "bar" ? (
          showCardFrame ? (
            <div
              className="relative flex h-[176px] w-[124px] flex-col items-center justify-between rounded-[14px] border p-2.5 shadow-2xl"
              style={{
                backgroundColor: spec.cardPrimaryHex,
                borderColor: `${spec.cardAccentHex}88`,
              }}
            >
              <div
                className="w-full rounded-[6px] py-1 text-center text-[10px] font-extrabold tracking-[0.08em] text-[#171314]"
                style={{ backgroundColor: spec.cardAccentHex }}
              >
                {spec.brandTitle}
              </div>
              <div
                className="flex h-[96px] w-[66px] flex-col items-center justify-center rounded-[10px] border border-white/40 text-center shadow-inner"
                style={{
                  background: `linear-gradient(145deg, ${spec.secondaryHex} 0%, ${spec.primaryHex} 52%, #b9892d 100%)`,
                }}
              >
                <span className="text-[7px] font-bold tracking-[0.08em] text-[#4c330a]/90">
                  {spec.engravings.brandLine}
                </span>
                <span className="mt-1 text-[10px] font-extrabold text-[#3c2707]">
                  {spec.engravings.finenessLine}
                </span>
                <span className="tnum mt-1 text-[12px] font-extrabold text-[#3c2707]">
                  {spec.engravings.weightLine}
                </span>
              </div>
              <span
                className="font-mono-code text-[8px] font-semibold tracking-[0.06em]"
                style={{ color: spec.cardAccentHex }}
              >
                {spec.engravings.serialLine}
              </span>
            </div>
          ) : (
            <div
              className="relative flex h-[142px] w-[96px] flex-col items-center justify-between rounded-[14px] border border-[#fff2c6]/60 px-2 py-4 shadow-2xl"
              style={{
                background: `linear-gradient(148deg, ${spec.secondaryHex} 0%, ${spec.primaryHex} 52%, #b8872c 100%)`,
              }}
            >
              <span className="text-[8px] font-extrabold tracking-[0.08em] text-[#4a320a]/90">
                {spec.engravings.brandLine}
              </span>
              <div className="text-center">
                <p className="text-[11px] font-bold text-[#3f2908]">
                  {spec.engravings.finenessLine}
                </p>
                <p className="tnum text-[15px] font-extrabold text-[#3a2506]">
                  {spec.engravings.weightLine}
                </p>
              </div>
              <span className="font-mono-code text-[7px] font-semibold text-[#4a320a]/75">
                {spec.engravings.serialLine}
              </span>
            </div>
          )
        ) : (
          <div className="relative flex h-[132px] w-[132px] items-center justify-center">
            <div
              className={`h-[96px] w-[96px] shadow-2xl ${
                spec.kind === "ring" || spec.kind === "bracelet"
                  ? "rounded-full border-[14px]"
                  : spec.kind === "earrings"
                    ? "flex items-center justify-center gap-4 border-0"
                    : spec.kind === "pendant"
                      ? "rounded-[48%_48%_44%_44%] border-2"
                      : "rounded-full border-2"
              }`}
              style={
                spec.kind === "earrings"
                  ? undefined
                  : spec.kind === "ring" || spec.kind === "bracelet"
                    ? {
                        borderColor: spec.primaryHex,
                        boxShadow: `inset 0 2px 10px rgba(255,255,255,0.45), 0 18px 28px -12px rgba(0,0,0,0.65)`,
                      }
                    : {
                        background: `linear-gradient(145deg, ${spec.secondaryHex} 0%, ${spec.primaryHex} 58%, #9f7a3d 100%)`,
                        borderColor: "rgba(255,255,255,0.4)",
                      }
              }
            >
              {spec.kind === "earrings" && (
                <>
                  <span
                    className="h-[68px] w-[34px] rounded-full border-[7px]"
                    style={{ borderColor: spec.primaryHex }}
                  />
                  <span
                    className="h-[68px] w-[34px] rounded-full border-[7px]"
                    style={{ borderColor: spec.primaryHex }}
                  />
                </>
              )}
              {(spec.kind === "pendant" || spec.kind === "medallion" || spec.kind === "necklace") && (
                <div className="flex h-full flex-col items-center justify-center text-center text-[#3a2a12]">
                  <span className="text-[12px] font-bold">{spec.karatText}</span>
                  <span className="tnum text-[11px] font-semibold">
                    {spec.engravings.weightLine}
                  </span>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
      {loading && (
        <span className="sr-only">{pick("Memuat model 3D...", "Loading 3D model...")}</span>
      )}
    </div>
  );
}
