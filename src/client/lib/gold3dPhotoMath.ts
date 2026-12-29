export type PhotoSegmentationMode = "cutout" | "framed";

export interface NormalizedRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface NormalizedPoint {
  x: number;
  y: number;
}

export interface PhotoExtractionOptions {
  /** Optional focus region inside the photo (0..1 normalized coords) */
  focusRect?: NormalizedRect | null;
  /** User-tapped points ON the subject to keep (0..1 normalized coords) */
  fgSeeds?: NormalizedPoint[];
  /** User-tapped points ON the background to erase (0..1 normalized coords) */
  bgSeeds?: NormalizedPoint[];
  /** Background removal tolerance 0..100 (default 45) */
  tolerance?: number;
  /** Preferred mode: auto, cutout, or framed */
  mode?: "auto" | "cutout" | "framed";
  /** Volumetric relief multiplier 0.4..1.8 (default 1.0) */
  reliefDepth?: number;
}

export interface PhotoCropBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  cropWidth: number;
  cropHeight: number;
}

export interface PhotoPixelAnalysis {
  mode: PhotoSegmentationMode;
  width: number;
  height: number;
  bgRgb: [number, number, number];
  hasAlphaBackground: boolean;
  foregroundRatio: number;
  aspectRatio: number;
  crop: PhotoCropBounds;
  /** Full-image binary foreground mask (1 = foreground, 0 = background) */
  mask: Uint8Array;
  /** Cropped foreground mask of size crop.cropWidth * crop.cropHeight */
  croppedMask: Uint8Array;
  /** Cropped smoothed heightmap (0..1) of size crop.cropWidth * crop.cropHeight */
  heightMap: Float32Array;
}

type LabColor = [number, number, number];

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function srgbToLinear(c: number): number {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

function labF(t: number): number {
  return t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
}

/** Convert sRGB (0..255) to perceptual CIE Lab */
export function rgbToLab(r: number, g: number, b: number): LabColor {
  const rl = srgbToLinear(r);
  const gl = srgbToLinear(g);
  const bl = srgbToLinear(b);

  const x = (rl * 0.4124564 + gl * 0.3575761 + bl * 0.1804375) / 0.95047;
  const y = rl * 0.2126729 + gl * 0.7151522 + bl * 0.072175;
  const z = (rl * 0.0193339 + gl * 0.119192 + bl * 0.9503041) / 1.08883;

  const fx = labF(x);
  const fy = labF(y);
  const fz = labF(z);

  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

/**
 * Perceptual Lab distance that down-weights lightness slightly so cast shadows
 * on a uniform table/desk are treated as background rather than gold subject.
 */
function shadowTolerantLabDist(a: LabColor, b: LabColor): number {
  const dL = (a[0] - b[0]) * 0.68;
  const da = (a[1] - b[1]) * 1.15;
  const db = (a[2] - b[2]) * 1.15;
  return Math.sqrt(dL * dL + da * da + db * db);
}

function fullLabDist(a: LabColor, b: LabColor): number {
  const dL = a[0] - b[0];
  const da = a[1] - b[1];
  const db = a[2] - b[2];
  return Math.sqrt(dL * dL + da * da + db * db);
}

function samplePatchLab(
  rgba: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number,
  cx: number,
  cy: number,
  radius: number,
): LabColor {
  let rSum = 0;
  let gSum = 0;
  let bSum = 0;
  let count = 0;
  for (let dy = -radius; dy <= radius; dy++) {
    const y = clamp(cy + dy, 0, height - 1);
    for (let dx = -radius; dx <= radius; dx++) {
      const x = clamp(cx + dx, 0, width - 1);
      const idx = (y * width + x) * 4;
      if (rgba[idx + 3] < 32) continue;
      rSum += rgba[idx];
      gSum += rgba[idx + 1];
      bSum += rgba[idx + 2];
      count++;
    }
  }
  if (count === 0) return [100, 0, 0];
  return rgbToLab(rSum / count, gSum / count, bSum / count);
}

function quantizePrototypes(samples: LabColor[], maxClusters: number, mergeDist = 11): LabColor[] {
  const clusters: Array<{ sum: [number, number, number]; count: number; mean: LabColor }> = [];
  for (const s of samples) {
    let bestIdx = -1;
    let bestD = mergeDist;
    for (let i = 0; i < clusters.length; i++) {
      const d = fullLabDist(s, clusters[i].mean);
      if (d < bestD) {
        bestD = d;
        bestIdx = i;
      }
    }
    if (bestIdx >= 0) {
      const c = clusters[bestIdx];
      c.sum[0] += s[0];
      c.sum[1] += s[1];
      c.sum[2] += s[2];
      c.count += 1;
      c.mean = [c.sum[0] / c.count, c.sum[1] / c.count, c.sum[2] / c.count];
    } else if (clusters.length < maxClusters) {
      clusters.push({ sum: [s[0], s[1], s[2]], count: 1, mean: [s[0], s[1], s[2]] });
    }
  }
  clusters.sort((a, b) => b.count - a.count);
  return clusters.map((c) => c.mean);
}

function minPrototypeDist(
  lab: LabColor,
  prototypes: LabColor[],
  shadowTolerant: boolean,
): number {
  let best = Number.POSITIVE_INFINITY;
  for (let i = 0; i < prototypes.length; i++) {
    const d = shadowTolerant
      ? shadowTolerantLabDist(lab, prototypes[i])
      : fullLabDist(lab, prototypes[i]);
    if (d < best) best = d;
  }
  return best;
}

/** 3x3 binary morphological dilation or erosion within ROI */
function morphPass(
  src: Uint8Array,
  width: number,
  rx0: number,
  ry0: number,
  rx1: number,
  ry1: number,
  op: "dilate" | "erode",
): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(src.length);
  out.set(src);
  for (let y = ry0; y <= ry1; y++) {
    for (let x = rx0; x <= rx1; x++) {
      let count = 0;
      for (let dy = -1; dy <= 1; dy++) {
        const ny = y + dy;
        if (ny < ry0 || ny > ry1) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          if (nx < rx0 || nx > rx1) continue;
          if (src[ny * width + nx] === 1) count++;
        }
      }
      const p = y * width + x;
      if (op === "dilate") {
        out[p] = src[p] === 1 || count >= 5 ? 1 : 0;
      } else {
        out[p] = src[p] === 1 && count >= 4 ? 1 : 0;
      }
    }
  }
  return out;
}

/** Keep only main connected component(s) relevant to user fgSeeds or center */
function filterConnectedComponents(
  mask: Uint8Array<ArrayBuffer>,
  width: number,
  height: number,
  rx0: number,
  ry0: number,
  rx1: number,
  ry1: number,
  fgSeedPixels: Array<[number, number]>,
): Uint8Array<ArrayBuffer> {
  const total = width * height;
  const labels = new Int32Array(total);
  const queue = new Int32Array(total);
  const compSizes: number[] = [0]; // 1-indexed
  const compCenters: Array<[number, number]> = [[0, 0]];
  let nextLabel = 1;

  for (let y = ry0; y <= ry1; y++) {
    for (let x = rx0; x <= rx1; x++) {
      const start = y * width + x;
      if (mask[start] !== 1 || labels[start] !== 0) continue;
      const label = nextLabel++;
      let head = 0;
      let tail = 0;
      let sumX = 0;
      let sumY = 0;
      labels[start] = label;
      queue[tail++] = start;

      while (head < tail) {
        const p = queue[head++];
        const px = p % width;
        const py = (p - px) / width;
        sumX += px;
        sumY += py;

        if (px > rx0) {
          const n = p - 1;
          if (mask[n] === 1 && labels[n] === 0) {
            labels[n] = label;
            queue[tail++] = n;
          }
        }
        if (px < rx1) {
          const n = p + 1;
          if (mask[n] === 1 && labels[n] === 0) {
            labels[n] = label;
            queue[tail++] = n;
          }
        }
        if (py > ry0) {
          const n = p - width;
          if (mask[n] === 1 && labels[n] === 0) {
            labels[n] = label;
            queue[tail++] = n;
          }
        }
        if (py < ry1) {
          const n = p + width;
          if (mask[n] === 1 && labels[n] === 0) {
            labels[n] = label;
            queue[tail++] = n;
          }
        }
      }

      compSizes[label] = tail;
      compCenters[label] = [sumX / tail, sumY / tail];
    }
  }

  if (nextLabel <= 2) {
    return mask;
  }

  const keepLabels = new Set<number>();

  if (fgSeedPixels.length > 0) {
    // Keep every component directly touched by (or closest to) any user foreground seed
    for (const [sx, sy] of fgSeedPixels) {
      let foundLabel = 0;
      for (let rad = 0; rad <= 4 && foundLabel === 0; rad++) {
        for (let dy = -rad; dy <= rad && foundLabel === 0; dy++) {
          for (let dx = -rad; dx <= rad && foundLabel === 0; dx++) {
            const nx = clamp(sx + dx, rx0, rx1);
            const ny = clamp(sy + dy, ry0, ry1);
            const l = labels[ny * width + nx];
            if (l > 0) foundLabel = l;
          }
        }
      }
      if (foundLabel > 0) keepLabels.add(foundLabel);
    }
  }

  if (keepLabels.size === 0) {
    // Score components by size + proximity to ROI center
    const midX = (rx0 + rx1) / 2;
    const midY = (ry0 + ry1) / 2;
    const roiDiag = Math.max(1, Math.hypot(rx1 - rx0 + 1, ry1 - ry0 + 1));

    let bestLabel = 1;
    let bestScore = -1;
    for (let l = 1; l < nextLabel; l++) {
      const [cx, cy] = compCenters[l];
      const distNorm = Math.hypot(cx - midX, cy - midY) / roiDiag;
      const score = compSizes[l] * (1.25 - distNorm * 0.75);
      if (score > bestScore) {
        bestScore = score;
        bestLabel = l;
      }
    }
    keepLabels.add(bestLabel);

    // Also keep secondary large component (e.g. second earring in a pair)
    const primarySize = compSizes[bestLabel];
    for (let l = 1; l < nextLabel; l++) {
      if (l !== bestLabel && compSizes[l] >= primarySize * 0.24) {
        keepLabels.add(l);
      }
    }
  }

  const cleaned = new Uint8Array(total);
  for (let i = 0; i < total; i++) {
    if (keepLabels.has(labels[i])) {
      cleaned[i] = 1;
    }
  }
  return cleaned;
}

/** Separable 3x3 box blur on heightMap inside foreground mask for pillowed smoothness */
function smoothHeightMap(
  heightMap: Float32Array,
  mask: Uint8Array,
  w: number,
  h: number,
  passes = 2,
): Float32Array {
  let cur = new Float32Array(heightMap);
  let next = new Float32Array(heightMap.length);
  for (let pass = 0; pass < passes; pass++) {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (mask[i] === 0) {
          next[i] = 0;
          continue;
        }
        let sum = 0;
        let cnt = 0;
        for (let dy = -1; dy <= 1; dy++) {
          const ny = y + dy;
          if (ny < 0 || ny >= h) continue;
          for (let dx = -1; dx <= 1; dx++) {
            const nx = x + dx;
            if (nx < 0 || nx >= w) continue;
            const ni = ny * w + nx;
            sum += mask[ni] === 1 ? cur[ni] : 0;
            cnt++;
          }
        }
        next[i] = cnt > 0 ? sum / cnt : cur[i];
      }
    }
    const tmp = cur;
    cur = next;
    next = tmp;
  }
  return cur;
}

export function analyzePhotoPixels(
  rgba: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number,
  options: PhotoExtractionOptions = {},
): PhotoPixelAnalysis {
  const totalPixels = width * height;
  if (totalPixels === 0 || rgba.length < totalPixels * 4) {
    return {
      mode: "framed",
      width,
      height,
      bgRgb: [255, 255, 255],
      hasAlphaBackground: false,
      foregroundRatio: 1,
      aspectRatio: height > 0 ? width / height : 1,
      crop: {
        minX: 0,
        minY: 0,
        maxX: Math.max(0, width - 1),
        maxY: Math.max(0, height - 1),
        cropWidth: width,
        cropHeight: height,
      },
      mask: new Uint8Array(totalPixels).fill(1),
      croppedMask: new Uint8Array(totalPixels).fill(1),
      heightMap: new Float32Array(totalPixels).fill(0.5),
    };
  }

  // Resolve active ROI from optional user focusRect
  const rect = options.focusRect;
  const rx0 = rect ? clamp(Math.floor(rect.x * width), 0, width - 1) : 0;
  const ry0 = rect ? clamp(Math.floor(rect.y * height), 0, height - 1) : 0;
  const rx1 = rect
    ? clamp(Math.ceil((rect.x + rect.w) * width) - 1, rx0 + 1, width - 1)
    : width - 1;
  const ry1 = rect
    ? clamp(Math.ceil((rect.y + rect.h) * height) - 1, ry0 + 1, height - 1)
    : height - 1;
  const roiW = rx1 - rx0 + 1;
  const roiH = ry1 - ry0 + 1;
  const roiArea = Math.max(1, roiW * roiH);

  // If user explicitly requested framed mode, return clean ROI crop immediately
  if (options.mode === "framed") {
    const mask = new Uint8Array(totalPixels);
    const croppedMask = new Uint8Array(roiW * roiH).fill(1);
    const heightMap = new Float32Array(roiW * roiH).fill(0.6);
    for (let y = ry0; y <= ry1; y++) {
      for (let x = rx0; x <= rx1; x++) {
        mask[y * width + x] = 1;
      }
    }
    return {
      mode: "framed",
      width,
      height,
      bgRgb: [255, 255, 255],
      hasAlphaBackground: false,
      foregroundRatio: 1,
      aspectRatio: clamp(roiW / Math.max(1, roiH), 0.25, 4),
      crop: { minX: rx0, minY: ry0, maxX: rx1, maxY: ry1, cropWidth: roiW, cropHeight: roiH },
      mask,
      croppedMask,
      heightMap,
    };
  }

  // Precompute CIE Lab & luminance for pixels inside ROI
  const labL = new Float32Array(totalPixels);
  const labA = new Float32Array(totalPixels);
  const labB = new Float32Array(totalPixels);
  const lumArr = new Float32Array(totalPixels);

  for (let y = ry0; y <= ry1; y++) {
    for (let x = rx0; x <= rx1; x++) {
      const p = y * width + x;
      const idx = p * 4;
      const r = rgba[idx];
      const g = rgba[idx + 1];
      const b = rgba[idx + 2];
      const [l, a, bVal] = rgbToLab(r, g, b);
      labL[p] = l;
      labA[p] = a;
      labB[p] = bVal;
      lumArr[p] = (r * 0.299 + g * 0.587 + b * 0.114) / 255;
    }
  }

  // Sample ROI border pixels to detect transparent PNGs and build multi-cluster background prototypes
  const borderSamples: LabColor[] = [];
  let transparentPerimeter = 0;
  let perimeterCount = 0;
  let bgRSum = 0;
  let bgGSum = 0;
  let bgBSum = 0;
  let bgCount = 0;

  const sampleBorder = (x: number, y: number) => {
    const p = y * width + x;
    const idx = p * 4;
    perimeterCount++;
    if (rgba[idx + 3] < 32) {
      transparentPerimeter++;
    } else {
      borderSamples.push([labL[p], labA[p], labB[p]]);
      bgRSum += rgba[idx];
      bgGSum += rgba[idx + 1];
      bgBSum += rgba[idx + 2];
      bgCount++;
    }
  };

  for (let x = rx0; x <= rx1; x++) {
    sampleBorder(x, ry0);
    if (ry1 > ry0) sampleBorder(x, ry1);
  }
  for (let y = ry0 + 1; y < ry1; y++) {
    sampleBorder(rx0, y);
    if (rx1 > rx0) sampleBorder(rx1, y);
  }

  const hasAlphaBackground =
    perimeterCount > 0 && transparentPerimeter / perimeterCount >= 0.15;
  const bgRgb: [number, number, number] =
    bgCount > 0
      ? [
          Math.round(bgRSum / bgCount),
          Math.round(bgGSum / bgCount),
          Math.round(bgBSum / bgCount),
        ]
      : [255, 255, 255];

  // Resolve normalized user seeds into pixel coords inside ROI
  const fgSeedPixels: Array<[number, number]> = (options.fgSeeds ?? []).map((pt) => [
    clamp(Math.round(pt.x * (width - 1)), rx0, rx1),
    clamp(Math.round(pt.y * (height - 1)), ry0, ry1),
  ]);
  const bgSeedPixels: Array<[number, number]> = (options.bgSeeds ?? []).map((pt) => [
    clamp(Math.round(pt.x * (width - 1)), rx0, rx1),
    clamp(Math.round(pt.y * (height - 1)), ry0, ry1),
  ]);

  let mask = new Uint8Array(totalPixels);

  if (hasAlphaBackground && bgSeedPixels.length === 0) {
    for (let y = ry0; y <= ry1; y++) {
      for (let x = rx0; x <= rx1; x++) {
        const p = y * width + x;
        mask[p] = rgba[p * 4 + 3] >= 48 ? 1 : 0;
      }
    }
  } else {
    // Build multi-cluster background prototypes (handles multi-tone tables & lighting gradients)
    const userBgLabs = bgSeedPixels.map(([sx, sy]) =>
      samplePatchLab(rgba, width, height, sx, sy, 2),
    );
    const bgPrototypes = [
      ...userBgLabs,
      ...quantizePrototypes(borderSamples, 8, 12),
    ];

    // Build foreground prototypes from user fgSeeds (or central distinct pixels)
    const fgPrototypes: LabColor[] =
      fgSeedPixels.length > 0
        ? fgSeedPixels.map(([sx, sy]) => samplePatchLab(rgba, width, height, sx, sy, 2))
        : [];

    const tolerance = clamp(options.tolerance ?? 45, 5, 95);
    // Map tolerance 5..95 to Lab distance threshold ~12..46
    const bgThreshold = 10 + (tolerance / 100) * 36;
    const neighborStepLimit = 9 + (tolerance / 100) * 14;

    const bgVisited = new Uint8Array(totalPixels);
    const queue = new Int32Array(totalPixels);
    let head = 0;
    let tail = 0;

    const isBackgroundCandidate = (p: number, parentP: number): boolean => {
      if (rgba[p * 4 + 3] < 48) return true;
      const lab: LabColor = [labL[p], labA[p], labB[p]];
      const dBg = minPrototypeDist(lab, bgPrototypes, true);

      // If user pinned foreground seeds, protect pixels clearly closer to foreground than background
      if (fgPrototypes.length > 0) {
        const dFg = minPrototypeDist(lab, fgPrototypes, false);
        if (dFg < dBg * 0.88 && dFg < 24) {
          return false;
        }
      }

      if (dBg <= bgThreshold) {
        if (parentP < 0) return true;
        // Edge-aware guard: stop crossing sharp chromatic boundaries
        const parentLab: LabColor = [labL[parentP], labA[parentP], labB[parentP]];
        const stepDist = shadowTolerantLabDist(lab, parentLab);
        return stepDist <= neighborStepLimit || dBg <= bgThreshold * 0.55;
      }
      return false;
    };

    const enqueueIfBg = (x: number, y: number, parentP: number, force = false) => {
      const p = y * width + x;
      if (bgVisited[p]) return;
      if (force || isBackgroundCandidate(p, parentP)) {
        bgVisited[p] = 1;
        queue[tail++] = p;
      }
    };

    // Seed flood-fill from ROI border
    for (let x = rx0; x <= rx1; x++) {
      enqueueIfBg(x, ry0, -1);
      if (ry1 > ry0) enqueueIfBg(x, ry1, -1);
    }
    for (let y = ry0 + 1; y < ry1; y++) {
      enqueueIfBg(rx0, y, -1);
      if (rx1 > rx0) enqueueIfBg(rx1, y, -1);
    }

    // Seed flood-fill directly from every user-tapped background eraser pin
    for (const [bx, by] of bgSeedPixels) {
      enqueueIfBg(bx, by, -1, true);
    }

    while (head < tail) {
      const p = queue[head++];
      const x = p % width;
      const y = (p - x) / width;
      if (x > rx0) enqueueIfBg(x - 1, y, p);
      if (x < rx1) enqueueIfBg(x + 1, y, p);
      if (y > ry0) enqueueIfBg(x, y - 1, p);
      if (y < ry1) enqueueIfBg(x, y + 1, p);
    }

    for (let y = ry0; y <= ry1; y++) {
      for (let x = rx0; x <= rx1; x++) {
        const p = y * width + x;
        mask[p] = bgVisited[p] ? 0 : 1;
      }
    }

    // Also stamp small foreground rescue circles around explicit user fgSeeds
    for (const [fx, fy] of fgSeedPixels) {
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          if (dx * dx + dy * dy > 5) continue;
          const nx = clamp(fx + dx, rx0, rx1);
          const ny = clamp(fy + dy, ry0, ry1);
          mask[ny * width + nx] = 1;
        }
      }
    }

    // Morphological close (fills shiny gold glare pinholes) + open (removes stray speckles)
    mask = morphPass(mask, width, rx0, ry0, rx1, ry1, "dilate");
    mask = morphPass(mask, width, rx0, ry0, rx1, ry1, "erode");

    // Keep only main connected component(s) matching fgSeeds or ROI center
    mask = filterConnectedComponents(mask, width, height, rx0, ry0, rx1, ry1, fgSeedPixels);
  }

  // Compute tight foreground bounding box inside ROI
  let fgCount = 0;
  let minX = rx1 + 1;
  let minY = ry1 + 1;
  let maxX = rx0 - 1;
  let maxY = ry0 - 1;

  for (let y = ry0; y <= ry1; y++) {
    for (let x = rx0; x <= rx1; x++) {
      if (mask[y * width + x] === 1) {
        fgCount++;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  const foregroundRatio = fgCount / roiArea;

  if (fgCount === 0 || minX > maxX || minY > maxY) {
    const fallbackMask = new Uint8Array(totalPixels);
    for (let y = ry0; y <= ry1; y++) {
      for (let x = rx0; x <= rx1; x++) {
        fallbackMask[y * width + x] = 1;
      }
    }
    return {
      mode: "framed",
      width,
      height,
      bgRgb,
      hasAlphaBackground,
      foregroundRatio: 1,
      aspectRatio: clamp(roiW / Math.max(1, roiH), 0.25, 4),
      crop: { minX: rx0, minY: ry0, maxX: rx1, maxY: ry1, cropWidth: roiW, cropHeight: roiH },
      mask: fallbackMask,
      croppedMask: new Uint8Array(roiW * roiH).fill(1),
      heightMap: new Float32Array(roiW * roiH).fill(0.55),
    };
  }

  const rawCropW = maxX - minX + 1;
  const rawCropH = maxY - minY + 1;
  const rawAspect = rawCropW / Math.max(1, rawCropH);

  const isCleanCutout =
    options.mode === "cutout"
      ? fgCount >= 16
      : foregroundRatio >= 0.04 &&
        foregroundRatio <= 0.88 &&
        rawAspect >= 0.18 &&
        rawAspect <= 5.5;

  const mode: PhotoSegmentationMode = isCleanCutout ? "cutout" : "framed";

  const cropMinX = isCleanCutout ? Math.max(rx0, minX - 1) : rx0;
  const cropMinY = isCleanCutout ? Math.max(ry0, minY - 1) : ry0;
  const cropMaxX = isCleanCutout ? Math.min(rx1, maxX + 1) : rx1;
  const cropMaxY = isCleanCutout ? Math.min(ry1, maxY + 1) : ry1;
  const cropWidth = cropMaxX - cropMinX + 1;
  const cropHeight = cropMaxY - cropMinY + 1;

  const croppedSize = cropWidth * cropHeight;
  const croppedMask = new Uint8Array(croppedSize);
  const distField = new Float32Array(croppedSize);
  const luminance = new Float32Array(croppedSize);

  const INF = 1e6;
  for (let cy = 0; cy < cropHeight; cy++) {
    for (let cx = 0; cx < cropWidth; cx++) {
      const sx = cropMinX + cx;
      const sy = cropMinY + cy;
      const sp = sy * width + sx;
      const cp = cy * cropWidth + cx;
      const isFg = isCleanCutout ? mask[sp] : 1;
      croppedMask[cp] = isFg;
      distField[cp] = isFg ? INF : 0;
      luminance[cp] = lumArr[sp];
    }
  }

  // 2-pass Chamfer 3-4 distance transform
  const ortho = 1;
  const diag = 1.414;
  for (let y = 0; y < cropHeight; y++) {
    for (let x = 0; x < cropWidth; x++) {
      const i = y * cropWidth + x;
      let d = distField[i];
      if (d === 0) continue;
      if (x > 0) d = Math.min(d, distField[i - 1] + ortho);
      if (y > 0) d = Math.min(d, distField[i - cropWidth] + ortho);
      if (x > 0 && y > 0) d = Math.min(d, distField[i - cropWidth - 1] + diag);
      if (x < cropWidth - 1 && y > 0) d = Math.min(d, distField[i - cropWidth + 1] + diag);
      distField[i] = d;
    }
  }

  let maxDist = 1;
  for (let y = cropHeight - 1; y >= 0; y--) {
    for (let x = cropWidth - 1; x >= 0; x--) {
      const i = y * cropWidth + x;
      let d = distField[i];
      if (d === 0) continue;
      if (x < cropWidth - 1) d = Math.min(d, distField[i + 1] + ortho);
      if (y < cropHeight - 1) d = Math.min(d, distField[i + cropWidth] + ortho);
      if (x < cropWidth - 1 && y < cropHeight - 1) d = Math.min(d, distField[i + cropWidth + 1] + diag);
      if (x > 0 && y < cropHeight - 1) d = Math.min(d, distField[i + cropWidth - 1] + diag);
      distField[i] = d;
      if (d > maxDist && d < INF * 0.5) maxDist = d;
    }
  }

  const rawHeightMap = new Float32Array(croppedSize);
  for (let i = 0; i < croppedSize; i++) {
    if (croppedMask[i] === 0) {
      rawHeightMap[i] = 0;
      continue;
    }
    const normD = distField[i] >= INF * 0.5 ? 1 : clamp(distField[i] / maxDist, 0, 1);
    const pillow = Math.pow(normD, 0.52);
    rawHeightMap[i] = clamp(pillow * 0.84 + luminance[i] * 0.16, 0.1, 1);
  }

  const heightMap = smoothHeightMap(rawHeightMap, croppedMask, cropWidth, cropHeight, 2);

  return {
    mode,
    width,
    height,
    bgRgb,
    hasAlphaBackground,
    foregroundRatio,
    aspectRatio: clamp(cropWidth / Math.max(1, cropHeight), 0.25, 4),
    crop: {
      minX: cropMinX,
      minY: cropMinY,
      maxX: cropMaxX,
      maxY: cropMaxY,
      cropWidth,
      cropHeight,
    },
    mask,
    croppedMask,
    heightMap,
  };
}
