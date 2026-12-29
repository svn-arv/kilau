import { describe, expect, it } from "vitest";
import { analyzePhotoPixels } from "./gold3dPhotoMath";

function createSolidBuffer(
  width: number,
  height: number,
  r: number,
  g: number,
  b: number,
  a = 255,
): Uint8ClampedArray {
  const buf = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    buf[i * 4] = r;
    buf[i * 4 + 1] = g;
    buf[i * 4 + 2] = b;
    buf[i * 4 + 3] = a;
  }
  return buf;
}

describe("analyzePhotoPixels", () => {
  it("isolates a gold disc centered on a white background into cutout mode with pillowed heightmap", () => {
    const w = 64;
    const h = 64;
    const buf = createSolidBuffer(w, h, 250, 250, 250, 255);
    const cx = 32;
    const cy = 32;
    const radius = 16;

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const dist = Math.hypot(x - cx, y - cy);
        if (dist <= radius) {
          const i = (y * w + x) * 4;
          buf[i] = 228;
          buf[i + 1] = 178;
          buf[i + 2] = 68;
          buf[i + 3] = 255;
        }
      }
    }

    const result = analyzePhotoPixels(buf, w, h);
    expect(result.mode).toBe("cutout");
    expect(result.hasAlphaBackground).toBe(false);
    expect(result.foregroundRatio).toBeGreaterThan(0.12);
    expect(result.foregroundRatio).toBeLessThan(0.3);
    expect(result.crop.cropWidth).toBeLessThan(40);
    expect(result.crop.cropHeight).toBeLessThan(40);

    // Center of cropped heightmap should be thicker than boundary edge
    const midX = Math.floor(result.crop.cropWidth / 2);
    const midY = Math.floor(result.crop.cropHeight / 2);
    const centerH = result.heightMap[midY * result.crop.cropWidth + midX];
    const edgeH = result.heightMap[0];
    expect(centerH).toBeGreaterThan(0.75);
    expect(edgeH).toBe(0);
  });

  it("detects transparent PNG silhouettes directly from alpha channel", () => {
    const w = 48;
    const h = 48;
    const buf = createSolidBuffer(w, h, 0, 0, 0, 0);

    for (let y = 12; y < 36; y++) {
      for (let x = 16; x < 32; x++) {
        const i = (y * w + x) * 4;
        buf[i] = 235;
        buf[i + 1] = 165;
        buf[i + 2] = 152;
        buf[i + 3] = 255;
      }
    }

    const result = analyzePhotoPixels(buf, w, h);
    expect(result.mode).toBe("cutout");
    expect(result.hasAlphaBackground).toBe(true);
    expect(result.crop.minX).toBeGreaterThanOrEqual(14);
    expect(result.crop.maxX).toBeLessThanOrEqual(34);
  });

  it("falls back to framed mode cleanly when image has full foreground coverage", () => {
    const w = 40;
    const h = 40;
    const buf = createSolidBuffer(w, h, 120, 80, 50, 255);
    const result = analyzePhotoPixels(buf, w, h);
    expect(result.mode).toBe("framed");
    expect(result.crop.cropWidth).toBe(w);
    expect(result.crop.cropHeight).toBe(h);
  });
});
