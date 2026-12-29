export type PhotoSegmentationMode = "cutout" | "framed";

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
  /** Cropped normalized heightmap (0..1) of size crop.cropWidth * crop.cropHeight */
  heightMap: Float32Array;
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function colorDist(
  r1: number,
  g1: number,
  b1: number,
  r2: number,
  g2: number,
  b2: number,
): number {
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  // Perceptually weighted Euclidean distance in sRGB
  return Math.sqrt(dr * dr * 0.299 + dg * dg * 0.587 + db * db * 0.114);
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[mid]
    : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function analyzePhotoPixels(
  rgba: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number,
): PhotoPixelAnalysis {
  const totalPixels = width * height;
  const mask = new Uint8Array(totalPixels);

  if (totalPixels === 0 || rgba.length < totalPixels * 4) {
    return {
      mode: "framed",
      width,
      height,
      bgRgb: [255, 255, 255],
      hasAlphaBackground: false,
      foregroundRatio: 1,
      aspectRatio: height > 0 ? width / height : 1,
      crop: { minX: 0, minY: 0, maxX: Math.max(0, width - 1), maxY: Math.max(0, height - 1), cropWidth: width, cropHeight: height },
      mask: new Uint8Array(totalPixels).fill(1),
      croppedMask: new Uint8Array(totalPixels).fill(1),
      heightMap: new Float32Array(totalPixels).fill(0.5),
    };
  }

  // Sample perimeter pixels for transparency & dominant background color
  const rs: number[] = [];
  const gs: number[] = [];
  const bs: number[] = [];
  let transparentPerimeter = 0;
  let perimeterCount = 0;

  const sampleBorder = (x: number, y: number) => {
    const idx = (y * width + x) * 4;
    perimeterCount++;
    if (rgba[idx + 3] < 32) {
      transparentPerimeter++;
    } else {
      rs.push(rgba[idx]);
      gs.push(rgba[idx + 1]);
      bs.push(rgba[idx + 2]);
    }
  };

  for (let x = 0; x < width; x++) {
    sampleBorder(x, 0);
    if (height > 1) sampleBorder(x, height - 1);
  }
  for (let y = 1; y < height - 1; y++) {
    sampleBorder(0, y);
    if (width > 1) sampleBorder(width - 1, y);
  }

  const hasAlphaBackground =
    perimeterCount > 0 && transparentPerimeter / perimeterCount >= 0.15;
  const bgRgb: [number, number, number] = [
    Math.round(median(rs) || 255),
    Math.round(median(gs) || 255),
    Math.round(median(bs) || 255),
  ];

  // Measure border color spread for mild adaptive threshold (uneven tabletop lighting)
  let spreadSum = 0;
  let spreadCount = 0;
  for (let i = 0; i < rs.length; i++) {
    spreadSum += colorDist(rs[i], gs[i], bs[i], bgRgb[0], bgRgb[1], bgRgb[2]);
    spreadCount++;
  }
  const avgSpread = spreadCount > 0 ? spreadSum / spreadCount : 0;
  const bgThreshold = clamp(28 + avgSpread * 0.9, 26, 48);

  if (hasAlphaBackground) {
    for (let i = 0; i < totalPixels; i++) {
      mask[i] = rgba[i * 4 + 3] >= 48 ? 1 : 0;
    }
  } else {
    // 4-connected BFS flood fill starting from perimeter background pixels
    const bgVisited = new Uint8Array(totalPixels);
    const queue = new Int32Array(totalPixels);
    let head = 0;
    let tail = 0;

    const tryEnqueue = (x: number, y: number) => {
      const p = y * width + x;
      if (bgVisited[p]) return;
      const idx = p * 4;
      const d = colorDist(
        rgba[idx],
        rgba[idx + 1],
        rgba[idx + 2],
        bgRgb[0],
        bgRgb[1],
        bgRgb[2],
      );
      if (d <= bgThreshold) {
        bgVisited[p] = 1;
        queue[tail++] = p;
      }
    };

    for (let x = 0; x < width; x++) {
      tryEnqueue(x, 0);
      if (height > 1) tryEnqueue(x, height - 1);
    }
    for (let y = 1; y < height - 1; y++) {
      tryEnqueue(0, y);
      if (width > 1) tryEnqueue(width - 1, y);
    }

    while (head < tail) {
      const p = queue[head++];
      const x = p % width;
      const y = (p - x) / width;
      if (x > 0) tryEnqueue(x - 1, y);
      if (x < width - 1) tryEnqueue(x + 1, y);
      if (y > 0) tryEnqueue(x, y - 1);
      if (y < height - 1) tryEnqueue(x, y + 1);
    }

    for (let i = 0; i < totalPixels; i++) {
      mask[i] = bgVisited[i] ? 0 : 1;
    }
  }

  // Compute tight foreground bounding box & coverage
  let fgCount = 0;
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (mask[y * width + x] === 1) {
        fgCount++;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  const foregroundRatio = fgCount / totalPixels;

  if (fgCount === 0 || minX > maxX || minY > maxY) {
    return {
      mode: "framed",
      width,
      height,
      bgRgb,
      hasAlphaBackground,
      foregroundRatio: 1,
      aspectRatio: clamp(width / Math.max(1, height), 0.25, 4),
      crop: { minX: 0, minY: 0, maxX: width - 1, maxY: height - 1, cropWidth: width, cropHeight: height },
      mask: new Uint8Array(totalPixels).fill(1),
      croppedMask: new Uint8Array(totalPixels).fill(1),
      heightMap: new Float32Array(totalPixels).fill(0.5),
    };
  }

  const rawCropW = maxX - minX + 1;
  const rawCropH = maxY - minY + 1;
  const rawAspect = rawCropW / Math.max(1, rawCropH);

  const isCleanCutout =
    foregroundRatio >= 0.06 &&
    foregroundRatio <= 0.86 &&
    rawAspect >= 0.2 &&
    rawAspect <= 5.0;

  const mode: PhotoSegmentationMode = isCleanCutout ? "cutout" : "framed";

  const cropMinX = isCleanCutout ? Math.max(0, minX - 1) : 0;
  const cropMinY = isCleanCutout ? Math.max(0, minY - 1) : 0;
  const cropMaxX = isCleanCutout ? Math.min(width - 1, maxX + 1) : width - 1;
  const cropMaxY = isCleanCutout ? Math.min(height - 1, maxY + 1) : height - 1;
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
      const idx = sp * 4;
      luminance[cp] =
        (rgba[idx] * 0.299 + rgba[idx + 1] * 0.587 + rgba[idx + 2] * 0.114) / 255;
    }
  }

  // Fast 2-pass Chamfer 3-4 distance transform over foreground mask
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

  const heightMap = new Float32Array(croppedSize);
  for (let i = 0; i < croppedSize; i++) {
    if (croppedMask[i] === 0) {
      heightMap[i] = 0;
      continue;
    }
    const normD = distField[i] >= INF * 0.5 ? 1 : clamp(distField[i] / maxDist, 0, 1);
    const pillow = Math.pow(normD, 0.55);
    heightMap[i] = clamp(pillow * 0.82 + luminance[i] * 0.18, 0.08, 1);
  }

  return {
    mode,
    width,
    height,
    bgRgb,
    hasAlphaBackground,
    foregroundRatio,
    aspectRatio: clamp(cropWidth / Math.max(1, cropHeight), 0.25, 4),
    crop: { minX: cropMinX, minY: cropMinY, maxX: cropMaxX, maxY: cropMaxY, cropWidth, cropHeight },
    mask,
    croppedMask,
    heightMap,
  };
}
