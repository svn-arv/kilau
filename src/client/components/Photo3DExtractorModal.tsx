import { useEffect, useRef, useState, type PointerEvent } from "react";
import {
  Check,
  Crop,
  Eraser,
  Eye,
  PlusCircle,
  RotateCcw,
  Sparkles,
  X,
} from "lucide-react";
import {
  analyzePhotoPixels,
  type NormalizedPoint,
  type NormalizedRect,
  type PhotoExtractionOptions,
} from "../lib/gold3dPhotoMath";
import { useI18n } from "../lib/i18n";
import {
  clearPhoto3DPrefs,
  loadPhoto3DPrefs,
  savePhoto3DPrefs,
} from "../lib/photo3dPrefs";

type ExtractorTool = "focus" | "fg" | "bg";

interface Photo3DExtractorModalProps {
  assetId: string;
  assetName: string;
  photoUrl: string;
  onClose: () => void;
  onSaved?: (prefs: PhotoExtractionOptions) => void;
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

export function Photo3DExtractorModal({
  assetId,
  assetName,
  photoUrl,
  onClose,
  onSaved,
}: Photo3DExtractorModalProps) {
  const { pick } = useI18n();
  const initialPrefs = loadPhoto3DPrefs(assetId);

  const [tool, setTool] = useState<ExtractorTool>("focus");
  const [focusRect, setFocusRect] = useState<NormalizedRect | null>(
    initialPrefs?.focusRect ?? null,
  );
  const [fgSeeds, setFgSeeds] = useState<NormalizedPoint[]>(
    initialPrefs?.fgSeeds ?? [],
  );
  const [bgSeeds, setBgSeeds] = useState<NormalizedPoint[]>(
    initialPrefs?.bgSeeds ?? [],
  );
  const [tolerance, setTolerance] = useState<number>(
    initialPrefs?.tolerance ?? 45,
  );
  const [mode, setMode] = useState<"auto" | "cutout" | "framed">(
    initialPrefs?.mode ?? "cutout",
  );
  const [reliefDepth, setReliefDepth] = useState<number>(
    initialPrefs?.reliefDepth ?? 1.0,
  );
  const [previewOnly, setPreviewOnly] = useState(false);

  const [imgState, setImgState] = useState<{
    img: HTMLImageElement;
    workW: number;
    workH: number;
    rgba: Uint8ClampedArray;
  } | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragStartRef = useRef<NormalizedPoint | null>(null);

  // Load source image once into an offscreen working RGBA buffer for real-time (<15ms) live previews
  useEffect(() => {
    let cancelled = false;
    setLoadFailed(false);

    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      if (cancelled) return;
      try {
        const natW = img.naturalWidth || img.width;
        const natH = img.naturalHeight || img.height;
        const maxWork = 144;
        const scale = Math.min(1, maxWork / Math.max(natW, natH));
        const workW = Math.max(16, Math.round(natW * scale));
        const workH = Math.max(16, Math.round(natH * scale));

        const off = document.createElement("canvas");
        off.width = workW;
        off.height = workH;
        const ctx = off.getContext("2d");
        if (!ctx) {
          setLoadFailed(true);
          return;
        }
        ctx.drawImage(img, 0, 0, workW, workH);
        const rgba = ctx.getImageData(0, 0, workW, workH).data;
        setImgState({ img, workW, workH, rgba });
      } catch {
        setLoadFailed(true);
      }
    };
    img.onerror = () => {
      if (!cancelled) setLoadFailed(true);
    };
    img.src = photoUrl;

    return () => {
      cancelled = true;
    };
  }, [photoUrl]);

  // Render live interactive cutout preview whenever user adjusts focus box, pins, tolerance, or mode
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !imgState) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const { img, workW, workH, rgba } = imgState;
    const maxPreview = 420;
    const scale = Math.min(1, maxPreview / Math.max(workW, workH));
    const pw = Math.max(160, Math.round(workW * (scale / Math.min(1, 144 / Math.max(img.naturalWidth || workW, img.naturalHeight || workH)))));
    const aspect = workW / Math.max(1, workH);
    const cw = aspect >= 1 ? maxPreview : Math.round(maxPreview * aspect);
    const ch = aspect >= 1 ? Math.round(maxPreview / aspect) : maxPreview;
    void pw;

    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw;
      canvas.height = ch;
    }

    const analysis = analyzePhotoPixels(rgba, workW, workH, {
      focusRect,
      fgSeeds,
      bgSeeds,
      tolerance,
      mode,
      reliefDepth,
    });

    // Draw dark obsidian velvet backdrop
    const bgGrad = ctx.createRadialGradient(cw / 2, ch / 2, 16, cw / 2, ch / 2, Math.max(cw, ch) * 0.65);
    bgGrad.addColorStop(0, "#2f1e24");
    bgGrad.addColorStop(1, "#140e10");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, cw, ch);

    // Draw dimmed full photo when not in pure cutout preview
    if (!previewOnly) {
      ctx.save();
      ctx.globalAlpha = 0.28;
      ctx.drawImage(img, 0, 0, cw, ch);
      ctx.restore();
    }

    // Build an offscreen masked foreground layer so extracted object glows crisply over velvet
    const maskCanvas = document.createElement("canvas");
    maskCanvas.width = workW;
    maskCanvas.height = workH;
    const mCtx = maskCanvas.getContext("2d");
    if (mCtx) {
      const mImg = mCtx.createImageData(workW, workH);
      for (let i = 0; i < workW * workH; i++) {
        mImg.data[i * 4] = 255;
        mImg.data[i * 4 + 1] = 255;
        mImg.data[i * 4 + 2] = 255;
        mImg.data[i * 4 + 3] = analysis.mask[i] === 1 ? 255 : 0;
      }
      mCtx.putImageData(mImg, 0, 0);

      const fgCanvas = document.createElement("canvas");
      fgCanvas.width = cw;
      fgCanvas.height = ch;
      const fCtx = fgCanvas.getContext("2d");
      if (fCtx) {
        fCtx.drawImage(img, 0, 0, cw, ch);
        fCtx.globalCompositeOperation = "destination-in";
        fCtx.drawImage(maskCanvas, 0, 0, cw, ch);
        ctx.drawImage(fgCanvas, 0, 0);
      }

      // Draw crisp rose-gold contour highlight around the extracted object
      if (!previewOnly) {
        ctx.fillStyle = "#e4b4ad";
        const sx = cw / workW;
        const sy = ch / workH;
        for (let y = 1; y < workH - 1; y++) {
          for (let x = 1; x < workW - 1; x++) {
            const p = y * workW + x;
            if (analysis.mask[p] !== 1) continue;
            if (
              analysis.mask[p - 1] === 0 ||
              analysis.mask[p + 1] === 0 ||
              analysis.mask[p - workW] === 0 ||
              analysis.mask[p + workW] === 0
            ) {
              ctx.fillRect(x * sx, y * sy, Math.max(1.5, sx), Math.max(1.5, sy));
            }
          }
        }
      }
    }

    // Draw focus rectangle overlay
    if (focusRect && !previewOnly) {
      const fx = focusRect.x * cw;
      const fy = focusRect.y * ch;
      const fw = focusRect.w * cw;
      const fh = focusRect.h * ch;
      ctx.save();
      ctx.strokeStyle = "#e4b4ad";
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.strokeRect(fx, fy, fw, fh);
      ctx.setLineDash([]);
      // Corner accents
      const corner = 10;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(fx, fy + corner);
      ctx.lineTo(fx, fy);
      ctx.lineTo(fx + corner, fy);
      ctx.moveTo(fx + fw - corner, fy);
      ctx.lineTo(fx + fw, fy);
      ctx.lineTo(fx + fw, fy + corner);
      ctx.moveTo(fx, fy + fh - corner);
      ctx.lineTo(fx, fy + fh);
      ctx.lineTo(fx + corner, fy + fh);
      ctx.moveTo(fx + fw - corner, fy + fh);
      ctx.lineTo(fx + fw, fy + fh);
      ctx.lineTo(fx + fw, fy + fh - corner);
      ctx.stroke();
      ctx.restore();
    }

    // Draw fg (+) and bg (-) seed pins
    if (!previewOnly) {
      for (const pt of fgSeeds) {
        const px = pt.x * cw;
        const py = pt.y * ch;
        ctx.beginPath();
        ctx.arc(px, py, 8, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(31, 106, 79, 0.92)";
        ctx.fill();
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = "#ffffff";
        ctx.font = "700 12px -apple-system, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("+", px, py + 0.5);
      }

      for (const pt of bgSeeds) {
        const px = pt.x * cw;
        const py = pt.y * ch;
        ctx.beginPath();
        ctx.arc(px, py, 8, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(171, 59, 51, 0.92)";
        ctx.fill();
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = "#ffffff";
        ctx.font = "700 13px -apple-system, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("−", px, py);
      }
    }
  }, [imgState, focusRect, fgSeeds, bgSeeds, tolerance, mode, reliefDepth, previewOnly]);

  function getNormalizedPoint(event: PointerEvent<HTMLCanvasElement>): NormalizedPoint | null {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: clamp((event.clientX - rect.left) / rect.width, 0, 1),
      y: clamp((event.clientY - rect.top) / rect.height, 0, 1),
    };
  }

  function handlePointerDown(event: PointerEvent<HTMLCanvasElement>) {
    const pt = getNormalizedPoint(event);
    if (!pt) return;
    if (previewOnly) setPreviewOnly(false);

    if (tool === "focus") {
      event.currentTarget.setPointerCapture?.(event.pointerId);
      dragStartRef.current = pt;
      setFocusRect({ x: pt.x, y: pt.y, w: 0.04, h: 0.04 });
    } else if (tool === "fg") {
      setFgSeeds((prev) => [...prev.slice(-11), pt]);
    } else {
      setBgSeeds((prev) => [...prev.slice(-11), pt]);
    }
  }

  function handlePointerMove(event: PointerEvent<HTMLCanvasElement>) {
    if (tool !== "focus" || !dragStartRef.current) return;
    const pt = getNormalizedPoint(event);
    if (!pt) return;
    const start = dragStartRef.current;
    const x = Math.min(start.x, pt.x);
    const y = Math.min(start.y, pt.y);
    const w = Math.max(0.06, Math.abs(pt.x - start.x));
    const h = Math.max(0.06, Math.abs(pt.y - start.y));
    setFocusRect({
      x: clamp(x, 0, 0.94),
      y: clamp(y, 0, 0.94),
      w: clamp(w, 0.06, 1 - x),
      h: clamp(h, 0.06, 1 - y),
    });
  }

  function handlePointerUp(event: PointerEvent<HTMLCanvasElement>) {
    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    if (tool === "focus" && dragStartRef.current) {
      dragStartRef.current = null;
      // Ignore tiny accidental clicks when using focus-box tool
      setFocusRect((prev) => (prev && prev.w < 0.08 && prev.h < 0.08 ? null : prev));
    }
  }

  function handleReset() {
    setFocusRect(null);
    setFgSeeds([]);
    setBgSeeds([]);
    setTolerance(45);
    setMode("cutout");
    setReliefDepth(1.0);
    setPreviewOnly(false);
    clearPhoto3DPrefs(assetId);
  }

  function handleApply() {
    const nextPrefs: PhotoExtractionOptions = {
      focusRect,
      fgSeeds,
      bgSeeds,
      tolerance,
      mode,
      reliefDepth,
    };
    savePhoto3DPrefs(assetId, nextPrefs);
    onSaved?.(nextPrefs);
    onClose();
  }

  return (
    <div
      className="animate-backdrop fixed inset-0 z-[60] flex items-end justify-center bg-black/55 backdrop-blur-[3px] sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={pick("Atur Fokus & Ekstrak 3D", "Focus & Extract 3D Object")}
        className="animate-sheet sheet-scroll flex max-h-[94dvh] w-full max-w-md flex-col overflow-hidden rounded-t-[26px] bg-[var(--ground)] shadow-2xl sm:rounded-[24px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="nav-glass shrink-0 border-b border-[var(--sep)] px-4 pb-3 pt-2.5">
          <div className="mx-auto mb-2.5 h-[5px] w-9 rounded-full bg-black/15 sm:hidden" />
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex min-w-0 items-center gap-1.5 text-[15px] font-semibold text-[var(--ink)]">
              <Crop className="h-4 w-4 shrink-0 text-[var(--accent)]" />
              <span className="truncate">
                {pick("Fokus & Ekstrak 3D", "Focus & Extract 3D")}
              </span>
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

        <div className="space-y-3.5 overflow-y-auto px-4 pb-[calc(env(safe-area-inset-bottom)+1.25rem)] pt-3.5">
          <p className="text-[12px] leading-relaxed text-[var(--ink-muted)]">
            {pick(
              `Tarik kotak di sekitar "${assetName}", lalu ketuk bagian emas (+) atau latar (−) untuk hasil potongan 3D yang bersih.`,
              `Drag a focus box around "${assetName}", then tap the gold (+) or background (−) for a clean 3D cutout.`,
            )}
          </p>

          {/* Interactive Tool Switcher */}
          <div
            className="segmented-track grid-cols-3"
            role="group"
            aria-label={pick("Alat ekstraksi", "Extraction tool")}
          >
            <button
              type="button"
              data-active={tool === "focus"}
              aria-pressed={tool === "focus"}
              onClick={() => setTool("focus")}
              className="segmented-item inline-flex items-center justify-center gap-1 px-1.5 text-[12px]"
            >
              <Crop className="h-3.5 w-3.5" />
              {pick("Fokus Area", "Focus Box")}
            </button>
            <button
              type="button"
              data-active={tool === "fg"}
              aria-pressed={tool === "fg"}
              onClick={() => setTool("fg")}
              className="segmented-item inline-flex items-center justify-center gap-1 px-1.5 text-[12px]"
            >
              <PlusCircle className="h-3.5 w-3.5 text-[var(--malachite)]" />
              {pick("Pilih Emas", "Keep Gold")}
            </button>
            <button
              type="button"
              data-active={tool === "bg"}
              aria-pressed={tool === "bg"}
              onClick={() => setTool("bg")}
              className="segmented-item inline-flex items-center justify-center gap-1 px-1.5 text-[12px]"
            >
              <Eraser className="h-3.5 w-3.5 text-[var(--hematite)]" />
              {pick("Hapus Latar", "Erase Bg")}
            </button>
          </div>

          {/* Interactive Cutout Preview Stage */}
          <div className="titanium-card relative flex min-h-[220px] items-center justify-center overflow-hidden rounded-[18px] p-2">
            {loadFailed ? (
              <p className="px-4 text-center text-[13px] text-white/75">
                {pick(
                  "Foto tidak bisa dibaca untuk ekstraksi. Gunakan model 3D Default atau unggah ulang foto.",
                  "Photo could not be read for extraction. Use the Default 3D model or re-upload the photo.",
                )}
              </p>
            ) : (
              <canvas
                ref={canvasRef}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                style={{ touchAction: "none" }}
                className="max-h-[260px] max-w-full cursor-crosshair rounded-[12px]"
              />
            )}

            <button
              type="button"
              onClick={() => setPreviewOnly((p) => !p)}
              aria-pressed={previewOnly}
              className="ios-press absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 rounded-full border border-white/15 bg-black/55 px-2.5 py-1 text-[11px] font-medium text-white/90 backdrop-blur-md"
            >
              <Eye className="h-3 w-3" />
              {previewOnly
                ? pick("Tampilkan Panduan", "Show Guides")
                : pick("Lihat Hasil", "Preview Cutout")}
            </button>
          </div>

          {/* Extraction Style + Sliders */}
          <div className="mineral-group space-y-3 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[12px] font-semibold text-[var(--ink)]">
                {pick("Gaya 3D", "3D Style")}
              </span>
              <div className="segmented-track grid-cols-2">
                <button
                  type="button"
                  data-active={mode !== "framed"}
                  aria-pressed={mode !== "framed"}
                  onClick={() => setMode("cutout")}
                  className="segmented-item inline-flex min-h-[28px] items-center gap-1 px-2.5 text-[12px]"
                >
                  <Sparkles className="h-3 w-3" />
                  {pick("Potong 3D", "3D Cutout")}
                </button>
                <button
                  type="button"
                  data-active={mode === "framed"}
                  aria-pressed={mode === "framed"}
                  onClick={() => setMode("framed")}
                  className="segmented-item min-h-[28px] px-2.5 text-[12px]"
                >
                  {pick("Bingkai Emas", "Gold Frame")}
                </button>
              </div>
            </div>

            {mode !== "framed" && (
              <>
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[12px]">
                    <label htmlFor="photo3d-tolerance" className="text-[var(--ink-secondary)]">
                      {pick("Toleransi Hapus Latar", "Background Removal")}
                    </label>
                    <span className="tnum font-semibold text-[var(--ink)]">
                      {tolerance}%
                    </span>
                  </div>
                  <input
                    id="photo3d-tolerance"
                    type="range"
                    min={10}
                    max={90}
                    step={2}
                    value={tolerance}
                    onChange={(e) => setTolerance(Number(e.target.value))}
                    className="w-full accent-[var(--accent)]"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[12px]">
                    <label htmlFor="photo3d-relief" className="text-[var(--ink-secondary)]">
                      {pick("Ketebalan Relief 3D", "3D Relief Depth")}
                    </label>
                    <span className="tnum font-semibold text-[var(--ink)]">
                      {reliefDepth.toFixed(1)}×
                    </span>
                  </div>
                  <input
                    id="photo3d-relief"
                    type="range"
                    min={0.5}
                    max={1.6}
                    step={0.1}
                    value={reliefDepth}
                    onChange={(e) => setReliefDepth(Number(e.target.value))}
                    className="w-full accent-[var(--accent)]"
                  />
                </div>
              </>
            )}

            {(fgSeeds.length > 0 || bgSeeds.length > 0 || focusRect) && (
              <p className="text-[11px] text-[var(--ink-muted)]">
                {focusRect ? pick("Area fokus aktif", "Focus box active") : pick("Full foto", "Full photo")}
                {" · "}
                +{fgSeeds.length} {pick("emas", "gold")} / −{bgSeeds.length}{" "}
                {pick("latar", "bg")}
              </p>
            )}
          </div>

          {/* Actions */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleReset}
              className="btn-secondary inline-flex items-center justify-center gap-1.5 px-3.5 text-[13px]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {pick("Reset", "Reset")}
            </button>
            <button
              type="button"
              onClick={handleApply}
              className="btn-primary flex flex-1 items-center justify-center gap-1.5 text-[14px]"
            >
              <Check className="h-4 w-4 text-[var(--titanium-warm)]" />
              {pick("Terapkan ke 3D", "Apply to 3D")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
