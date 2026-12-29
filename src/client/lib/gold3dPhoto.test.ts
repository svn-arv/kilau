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
  it("isolates a gold disc centered on a shaded white background into cutout mode with smooth heightmap", () => {
    const w = 64;
    const h = 64;
    const buf = createSolidBuffer(w, h, 248, 248, 248, 255);
    // Add a cast shadow gradient across the right side of the table
    for (let y = 0; y < h; y++) {
      for (let x = 36; x < w; x++) {
        const i = (y * w + x) * 4;
        buf[i] = 212;
        buf[i + 1] = 212;
        buf[i + 2] = 212;
      }
    }

    const cx = 32;
    const cy = 32;
    const radius = 15;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (Math.hypot(x - cx, y - cy) <= radius) {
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
    expect(result.crop.cropWidth).toBeLessThan(38);
    expect(result.crop.cropHeight).toBeLessThan(38);

    const midX = Math.floor(result.crop.cropWidth / 2);
    const midY = Math.floor(result.crop.cropHeight / 2);
    const centerH = result.heightMap[midY * result.crop.cropWidth + midX];
    expect(centerH).toBeGreaterThan(0.7);
    expect(result.heightMap[0]).toBe(0);
  });

  it("respects user focusRect and fgSeed to extract only the chosen object from a multi-object photo", () => {
    const w = 80;
    const h = 60;
    const buf = createSolidBuffer(w, h, 245, 245, 245, 255);

    // Left object (unwanted distractor box at x=8..24)
    for (let y = 18; y < 42; y++) {
      for (let x = 8; x < 24; x++) {
        const i = (y * w + x) * 4;
        buf[i] = 60;
        buf[i + 1] = 90;
        buf[i + 2] = 160;
      }
    }

    // Right object (target gold bar at x=50..68)
    for (let y = 14; y < 46; y++) {
      for (let x = 50; x < 68; x++) {
        const i = (y * w + x) * 4;
        buf[i] = 235;
        buf[i + 1] = 184;
        buf[i + 2] = 70;
      }
    }

    const result = analyzePhotoPixels(buf, w, h, {
      focusRect: { x: 0.5, y: 0.1, w: 0.45, h: 0.8 },
      fgSeeds: [{ x: 0.72, y: 0.5 }],
      tolerance: 45,
    });

    expect(result.mode).toBe("cutout");
    expect(result.crop.minX).toBeGreaterThanOrEqual(48);
    expect(result.crop.maxX).toBeLessThanOrEqual(70);
  });

  it("removes interior background pockets when user places a bgSeed", () => {
    const w = 64;
    const h = 64;
    const buf = createSolidBuffer(w, h, 246, 246, 246, 255);
    // Gold ring (outer r=20, inner hole r=10 filled with contrasting dark surface)
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const d = Math.hypot(x - 32, y - 32);
        const i = (y * w + x) * 4;
        if (d <= 20 && d >= 10) {
          buf[i] = 232;
          buf[i + 1] = 180;
          buf[i + 2] = 65;
        } else if (d < 10) {
          buf[i] = 90;
          buf[i + 1] = 65;
          buf[i + 2] = 55;
        }
      }
    }

    const withBgSeed = analyzePhotoPixels(buf, w, h, {
      bgSeeds: [{ x: 0.5, y: 0.5 }],
      tolerance: 45,
    });
    expect(withBgSeed.mode).toBe("cutout");
    // Center hole pixel should be erased (0)
    expect(withBgSeed.mask[32 * w + 32]).toBe(0);
    // Ring band pixel should remain foreground (1)
    expect(withBgSeed.mask[32 * w + 47]).toBe(1);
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

  it("falls back to framed mode cleanly when image has uniform coverage or framed is forced", () => {
    const w = 40;
    const h = 40;
    const buf = createSolidBuffer(w, h, 120, 80, 50, 255);
    const result = analyzePhotoPixels(buf, w, h);
    expect(result.mode).toBe("framed");
    expect(result.crop.cropWidth).toBe(w);
    expect(result.crop.cropHeight).toBe(h);
  });
});
