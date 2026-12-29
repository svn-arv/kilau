import { formatGrams } from "../../shared/gold";
import { buildGold3DSpec, getGold3DKindLabel } from "../../shared/gold3d";
import type { FullAsset } from "../lib/api";
import { useI18n } from "../lib/i18n";

interface Gold3DBoxFallbackProps {
  assets: FullAsset[];
  photoUrlsByAssetId: Record<string, string>;
  selectedAssetId: string | null;
  onSelectAssetId: (assetId: string) => void;
  loading?: boolean;
}

export function Gold3DBoxFallback({
  assets,
  photoUrlsByAssetId,
  selectedAssetId,
  onSelectAssetId,
  loading = false,
}: Gold3DBoxFallbackProps) {
  const { locale, pick } = useI18n();

  return (
    <div
      role="region"
      aria-label={pick("Kotak perhiasan brankas 3D", "3D vault jewelry box")}
      className="flex h-full w-full flex-col justify-center overflow-y-auto p-3.5"
    >
      <div className="mx-auto w-full max-w-[380px] rounded-[18px] border-2 border-[#e4b4ad]/35 bg-[#1b1316] p-2.5 shadow-2xl">
        <div className="mb-2 flex items-center justify-between px-1">
          <span className="text-[9px] font-bold uppercase tracking-[0.12em] text-[#e4b4ad]/80">
            KARATKU · {pick("KOTAK BRANKAS", "VAULT BOX")}
          </span>
          <span className="tnum text-[9px] text-[#e4b4ad]/60">
            {assets.length} {pick("item", assets.length === 1 ? "piece" : "pieces")}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2 rounded-[12px] bg-[#2f1d23] p-2 shadow-inner">
          {assets.map((asset) => {
            const spec = buildGold3DSpec(asset);
            const isSelected = asset.id === selectedAssetId;
            const photoUrl = photoUrlsByAssetId[asset.id];

            return (
              <button
                key={asset.id}
                type="button"
                onClick={() => onSelectAssetId(asset.id)}
                aria-pressed={isSelected}
                aria-label={asset.name}
                className={`ios-press flex flex-col items-center justify-between rounded-[10px] border p-2 text-center transition-all focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--titanium-warm)] ${
                  isSelected
                    ? "border-[var(--titanium-warm)] bg-[#482a34] shadow-md"
                    : "border-white/10 bg-[#25161b]/80 hover:border-white/25"
                }`}
              >
                {photoUrl ? (
                  <img
                    src={photoUrl}
                    alt={asset.name}
                    className="h-10 w-10 rounded-lg border border-white/20 object-cover"
                  />
                ) : (
                  <div
                    className={`flex h-10 w-10 items-center justify-center shadow-inner ${
                      spec.kind === "bar"
                        ? "rounded-[6px] border border-[#fff3cb]/55"
                        : spec.kind === "ring" || spec.kind === "bracelet"
                          ? "rounded-full border-[6px]"
                          : "rounded-full border border-white/35"
                    }`}
                    style={
                      spec.kind === "ring" || spec.kind === "bracelet"
                        ? { borderColor: spec.primaryHex }
                        : {
                            background: `linear-gradient(145deg, ${spec.secondaryHex} 0%, ${spec.primaryHex} 60%, #a57a29 100%)`,
                          }
                    }
                  >
                    {spec.kind === "bar" && (
                      <span className="text-[7px] font-extrabold text-[#473008]">
                        {spec.karatText}
                      </span>
                    )}
                  </div>
                )}
                <span className="mt-1.5 w-full truncate text-[9px] font-semibold text-[#f4f4f5]">
                  {getGold3DKindLabel(spec.kind, locale)}
                </span>
                <span className="tnum text-[8px] text-[#e4b4ad]/75">
                  {formatGrams(asset.details.netGoldWeightG)}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {loading && (
        <span className="sr-only">
          {pick("Memuat kotak perhiasan 3D...", "Loading 3D jewelry box...")}
        </span>
      )}
    </div>
  );
}
