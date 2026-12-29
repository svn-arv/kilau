import * as THREE from "three";
import type { Gold3DSpec } from "../../shared/gold3d";
import {
  analyzePhotoPixels,
  type PhotoExtractionOptions,
  type PhotoSegmentationMode,
} from "./gold3dPhotoMath";
import type { BuiltGold3DAsset } from "./gold3dScene";
import { serializePhoto3DPrefs } from "./photo3dPrefs";

export interface Photo3DData {
  url: string;
  mode: PhotoSegmentationMode;
  aspectRatio: number;
  reliefDepth: number;
  colorCanvas: HTMLCanvasElement;
  bumpCanvas: HTMLCanvasElement;
  croppedMask: Uint8Array;
  heightMap: Float32Array;
  maskWidth: number;
  maskHeight: number;
}

const MAX_CACHE_ENTRIES = 48;
const analysisCache = new Map<string, Promise<Photo3DData | null>>();

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function makeRoundedRectShape(width: number, height: number, radius: number): THREE.Shape {
  const w = width / 2;
  const h = height / 2;
  const r = Math.min(radius, w * 0.45, h * 0.45);
  const shape = new THREE.Shape();
  shape.moveTo(-w + r, -h);
  shape.lineTo(w - r, -h);
  shape.quadraticCurveTo(w, -h, w, -h + r);
  shape.lineTo(w, h - r);
  shape.quadraticCurveTo(w, h, w - r, h);
  shape.lineTo(-w + r, h);
  shape.quadraticCurveTo(-w, h, -w, h - r);
  shape.lineTo(-w, -h + r);
  shape.quadraticCurveTo(-w, -h, -w + r, -h);
  return shape;
}

function normalizePlaneUVs(geometry: THREE.BufferGeometry, width: number, height: number) {
  const pos = geometry.attributes.position;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    uv[i * 2] = (pos.getX(i) + width / 2) / width;
    uv[i * 2 + 1] = (pos.getY(i) + height / 2) / height;
  }
  geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Failed to load photo for 3D reconstruction."));
    img.src = url;
  });
}

function resampleGridMask(
  src: Uint8Array,
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number,
): Uint8Array {
  const out = new Uint8Array(dstW * dstH);
  for (let y = 0; y < dstH; y++) {
    const sy = Math.min(srcH - 1, Math.floor((y / Math.max(1, dstH - 1)) * (srcH - 1)));
    for (let x = 0; x < dstW; x++) {
      const sx = Math.min(srcW - 1, Math.floor((x / Math.max(1, dstW - 1)) * (srcW - 1)));
      out[y * dstW + x] = src[sy * srcW + sx];
    }
  }
  return out;
}

function resampleGridFloat(
  src: Float32Array,
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number,
): Float32Array {
  const out = new Float32Array(dstW * dstH);
  for (let y = 0; y < dstH; y++) {
    const fy = (y / Math.max(1, dstH - 1)) * (srcH - 1);
    const y0 = Math.floor(fy);
    const y1 = Math.min(srcH - 1, y0 + 1);
    const ty = fy - y0;
    for (let x = 0; x < dstW; x++) {
      const fx = (x / Math.max(1, dstW - 1)) * (srcW - 1);
      const x0 = Math.floor(fx);
      const x1 = Math.min(srcW - 1, x0 + 1);
      const tx = fx - x0;
      const v00 = src[y0 * srcW + x0];
      const v10 = src[y0 * srcW + x1];
      const v01 = src[y1 * srcW + x0];
      const v11 = src[y1 * srcW + x1];
      const top = v00 + (v10 - v00) * tx;
      const bot = v01 + (v11 - v01) * tx;
      out[y * dstW + x] = top + (bot - top) * ty;
    }
  }
  return out;
}

export function loadPhotoAnalysisFromUrl(
  url: string,
  options?: PhotoExtractionOptions | null,
): Promise<Photo3DData | null> {
  if (typeof document === "undefined" || !url) {
    return Promise.resolve(null);
  }
  const cacheKey = `${url}::${serializePhoto3DPrefs(options)}`;
  const existing = analysisCache.get(cacheKey);
  if (existing) return existing;

  const task = (async (): Promise<Photo3DData | null> => {
    try {
      const img = await loadImage(url);
      const natW = img.naturalWidth || img.width;
      const natH = img.naturalHeight || img.height;
      if (natW < 8 || natH < 8) return null;

      // Working analysis canvas <= 144px for crisp detail in <20ms on mobile
      const maxWork = 144;
      const workScale = Math.min(1, maxWork / Math.max(natW, natH));
      const workW = Math.max(16, Math.round(natW * workScale));
      const workH = Math.max(16, Math.round(natH * workScale));

      const workCanvas = document.createElement("canvas");
      workCanvas.width = workW;
      workCanvas.height = workH;
      const wCtx = workCanvas.getContext("2d");
      if (!wCtx) return null;
      wCtx.drawImage(img, 0, 0, workW, workH);
      const imageData = wCtx.getImageData(0, 0, workW, workH);
      const analysis = analyzePhotoPixels(imageData.data, workW, workH, options ?? {});

      // Build crisp cropped high-res canvas (<= 512px) for PBR texture mapping
      const srcCropX = (analysis.crop.minX / workW) * natW;
      const srcCropY = (analysis.crop.minY / workH) * natH;
      const srcCropW = Math.max(1, (analysis.crop.cropWidth / workW) * natW);
      const srcCropH = Math.max(1, (analysis.crop.cropHeight / workH) * natH);

      const maxOut = 512;
      const outScale = Math.min(1, maxOut / Math.max(srcCropW, srcCropH));
      const outW = Math.max(32, Math.round(srcCropW * outScale));
      const outH = Math.max(32, Math.round(srcCropH * outScale));

      const colorCanvas = document.createElement("canvas");
      colorCanvas.width = outW;
      colorCanvas.height = outH;
      const cCtx = colorCanvas.getContext("2d");
      if (!cCtx) return null;
      cCtx.drawImage(img, srcCropX, srcCropY, srcCropW, srcCropH, 0, 0, outW, outH);

      // Build matching luminance bump canvas for crisp embossed relief
      const bumpCanvas = document.createElement("canvas");
      bumpCanvas.width = outW;
      bumpCanvas.height = outH;
      const bCtx = bumpCanvas.getContext("2d");
      if (!bCtx) return null;
      bCtx.drawImage(colorCanvas, 0, 0);
      const bData = bCtx.getImageData(0, 0, outW, outH);
      const px = bData.data;
      for (let i = 0; i < px.length; i += 4) {
        const lum = Math.round(px[i] * 0.299 + px[i + 1] * 0.587 + px[i + 2] * 0.114);
        px[i] = lum;
        px[i + 1] = lum;
        px[i + 2] = lum;
        px[i + 3] = 255;
      }
      bCtx.putImageData(bData, 0, 0);

      // Higher-resolution mesh grid (up to 72x72) for smooth jewelry contours
      const meshMax = 72;
      const aspect = analysis.aspectRatio;
      const maskWidth = aspect >= 1 ? meshMax : Math.max(22, Math.round(meshMax * aspect));
      const maskHeight = aspect >= 1 ? Math.max(22, Math.round(meshMax / aspect)) : meshMax;

      return {
        url,
        mode: analysis.mode,
        aspectRatio: aspect,
        reliefDepth: clamp(options?.reliefDepth ?? 1.0, 0.4, 1.8),
        colorCanvas,
        bumpCanvas,
        croppedMask: resampleGridMask(
          analysis.croppedMask,
          analysis.crop.cropWidth,
          analysis.crop.cropHeight,
          maskWidth,
          maskHeight,
        ),
        heightMap: resampleGridFloat(
          analysis.heightMap,
          analysis.crop.cropWidth,
          analysis.crop.cropHeight,
          maskWidth,
          maskHeight,
        ),
        maskWidth,
        maskHeight,
      };
    } catch {
      return null;
    }
  })();

  if (analysisCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = analysisCache.keys().next().value;
    if (oldestKey) analysisCache.delete(oldestKey);
  }
  analysisCache.set(cacheKey, task);
  return task;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 10, size / 2, size / 2, size / 2);
  grad.addColorStop(0, "rgba(0, 0, 0, 0.44)");
  grad.addColorStop(0.55, "rgba(0, 0, 0, 0.14)");
  grad.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}

function createHallmarkBackTexture(spec: Gold3DSpec): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, spec.secondaryHex);
  grad.addColorStop(0.5, spec.primaryHex);
  grad.addColorStop(1, "#a77c2f");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = "rgba(80,56,14,0.34)";
  ctx.lineWidth = 4;
  ctx.strokeRect(36, 36, size - 72, size - 72);

  ctx.fillStyle = "rgba(68,46,10,0.8)";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "700 40px -apple-system, BlinkMacSystemFont, sans-serif";
  ctx.fillText(spec.engravings.brandLine, size / 2, size / 2 - 42);
  ctx.font = "700 32px -apple-system, BlinkMacSystemFont, sans-serif";
  ctx.fillText(spec.engravings.weightLine, size / 2, size / 2 + 12);
  ctx.font = "600 22px ui-monospace, SFMono-Regular, monospace";
  ctx.fillText(spec.engravings.serialLine, size / 2, size / 2 + 64);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function buildSculptedCutoutGeometries(
  photo: Photo3DData,
  maxSpan: number,
  thickness: number,
): { frontGeo: THREE.BufferGeometry; backGeo: THREE.BufferGeometry; edgeGeo: THREE.BufferGeometry } {
  const gw = photo.maskWidth;
  const gh = photo.maskHeight;
  const cw = gw - 1;
  const ch = gh - 1;

  const worldW = photo.aspectRatio >= 1 ? maxSpan : maxSpan * photo.aspectRatio;
  const worldH = photo.aspectRatio >= 1 ? maxSpan / photo.aspectRatio : maxSpan;

  const frontPositions: number[] = [];
  const frontUvs: number[] = [];
  const frontIndices: number[] = [];

  const backPositions: number[] = [];
  const backIndices: number[] = [];

  const vertexIndex = new Int32Array(gw * gh).fill(-1);

  const cellSolid = (cx: number, cy: number): boolean => {
    if (cx < 0 || cy < 0 || cx >= cw || cy >= ch) return false;
    const i00 = photo.croppedMask[cy * gw + cx];
    const i10 = photo.croppedMask[cy * gw + cx + 1];
    const i01 = photo.croppedMask[(cy + 1) * gw + cx];
    const i11 = photo.croppedMask[(cy + 1) * gw + cx + 1];
    return i00 + i10 + i01 + i11 >= 2;
  };

  // Emit vertices only referenced by solid cells
  let nextVert = 0;
  for (let cy = 0; cy < ch; cy++) {
    for (let cx = 0; cx < cw; cx++) {
      if (!cellSolid(cx, cy)) continue;
      const corners = [
        [cx, cy],
        [cx + 1, cy],
        [cx, cy + 1],
        [cx + 1, cy + 1],
      ];
      for (const [vx, vy] of corners) {
        const p = vy * gw + vx;
        if (vertexIndex[p] === -1) {
          vertexIndex[p] = nextVert++;
          const u = vx / Math.max(1, cw);
          const v = 1 - vy / Math.max(1, ch);
          const px = (u - 0.5) * worldW;
          const py = (v - 0.5) * worldH;
          const rawH = photo.heightMap[p];
          const z = Math.max(0.03, rawH) * thickness;

          frontPositions.push(px, py, z);
          frontUvs.push(u, v);

          backPositions.push(px, py, -z * 0.72);
        }
      }

      const a = vertexIndex[cy * gw + cx];
      const b = vertexIndex[cy * gw + cx + 1];
      const c = vertexIndex[(cy + 1) * gw + cx];
      const d = vertexIndex[(cy + 1) * gw + cx + 1];

      // Front CCW triangles facing +Z
      frontIndices.push(a, c, b);
      frontIndices.push(b, c, d);

      // Back CW triangles facing -Z
      backIndices.push(a, b, c);
      backIndices.push(b, d, c);
    }
  }

  // Collect boundary edges & run 2-pass Laplacian smoothing on silhouette vertices
  // to eliminate jagged pixel-staircase outlines on curved rings/pendants
  const boundaryPairs: Array<[number, number]> = [];
  const adj = new Map<number, Set<number>>();
  const addBoundaryEdge = (p1: number, p2: number) => {
    const i1 = vertexIndex[p1];
    const i2 = vertexIndex[p2];
    if (i1 === -1 || i2 === -1) return;
    boundaryPairs.push([i1, i2]);
    if (!adj.has(i1)) adj.set(i1, new Set());
    if (!adj.has(i2)) adj.set(i2, new Set());
    adj.get(i1)!.add(i2);
    adj.get(i2)!.add(i1);
  };

  for (let cy = 0; cy < ch; cy++) {
    for (let cx = 0; cx < cw; cx++) {
      if (!cellSolid(cx, cy)) continue;
      if (!cellSolid(cx, cy - 1)) addBoundaryEdge(cy * gw + cx + 1, cy * gw + cx);
      if (!cellSolid(cx, cy + 1)) addBoundaryEdge((cy + 1) * gw + cx, (cy + 1) * gw + cx + 1);
      if (!cellSolid(cx - 1, cy)) addBoundaryEdge(cy * gw + cx, (cy + 1) * gw + cx);
      if (!cellSolid(cx + 1, cy)) addBoundaryEdge((cy + 1) * gw + cx + 1, cy * gw + cx + 1);
    }
  }

  for (let pass = 0; pass < 2; pass++) {
    const updates: Array<[number, number, number]> = [];
    adj.forEach((neighbors, idx) => {
      if (neighbors.size < 2) return;
      let sx = 0;
      let sy = 0;
      neighbors.forEach((n) => {
        sx += frontPositions[n * 3];
        sy += frontPositions[n * 3 + 1];
      });
      const avgX = sx / neighbors.size;
      const avgY = sy / neighbors.size;
      const nx = frontPositions[idx * 3] * 0.52 + avgX * 0.48;
      const ny = frontPositions[idx * 3 + 1] * 0.52 + avgY * 0.48;
      updates.push([idx, nx, ny]);
    });
    for (const [idx, nx, ny] of updates) {
      frontPositions[idx * 3] = nx;
      frontPositions[idx * 3 + 1] = ny;
      backPositions[idx * 3] = nx;
      backPositions[idx * 3 + 1] = ny;
      frontUvs[idx * 2] = clamp(nx / worldW + 0.5, 0, 1);
      frontUvs[idx * 2 + 1] = clamp(ny / worldH + 0.5, 0, 1);
    }
  }

  // Stitch smoothed silhouette boundary edges between front and back surfaces
  const edgePositions: number[] = [];
  const edgeIndices: number[] = [];
  let eVert = 0;

  for (const [i1, i2] of boundaryPairs) {
    const f1x = frontPositions[i1 * 3];
    const f1y = frontPositions[i1 * 3 + 1];
    const f1z = frontPositions[i1 * 3 + 2];
    const f2x = frontPositions[i2 * 3];
    const f2y = frontPositions[i2 * 3 + 1];
    const f2z = frontPositions[i2 * 3 + 2];
    const b1z = backPositions[i1 * 3 + 2];
    const b2z = backPositions[i2 * 3 + 2];

    edgePositions.push(f1x, f1y, f1z, f2x, f2y, f2z, f1x, f1y, b1z, f2x, f2y, b2z);
    edgeIndices.push(eVert, eVert + 2, eVert + 1);
    edgeIndices.push(eVert + 1, eVert + 2, eVert + 3);
    eVert += 4;
  }

  const frontGeo = new THREE.BufferGeometry();
  frontGeo.setAttribute("position", new THREE.Float32BufferAttribute(frontPositions, 3));
  frontGeo.setAttribute("uv", new THREE.Float32BufferAttribute(frontUvs, 2));
  frontGeo.setIndex(frontIndices);
  frontGeo.computeVertexNormals();

  const backGeo = new THREE.BufferGeometry();
  backGeo.setAttribute("position", new THREE.Float32BufferAttribute(backPositions, 3));
  backGeo.setIndex(backIndices);
  backGeo.computeVertexNormals();

  const edgeGeo = new THREE.BufferGeometry();
  edgeGeo.setAttribute("position", new THREE.Float32BufferAttribute(edgePositions, 3));
  edgeGeo.setIndex(edgeIndices);
  edgeGeo.computeVertexNormals();

  return { frontGeo, backGeo, edgeGeo };
}

export function buildPhoto3DAssetGroup(
  spec: Gold3DSpec,
  photo: Photo3DData,
  options: { showCertiCard: boolean },
): BuiltGold3DAsset {
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    textures.push(t);
    return t;
  };

  const photoTex = trackTex(new THREE.CanvasTexture(photo.colorCanvas));
  photoTex.colorSpace = THREE.SRGBColorSpace;
  photoTex.anisotropy = 4;

  const bumpTex = trackTex(new THREE.CanvasTexture(photo.bumpCanvas));

  const goldMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(spec.primaryHex),
      metalness: 0.94,
      roughness: 0.2,
      clearcoat: 0.35,
      clearcoatRoughness: 0.14,
      reflectivity: 1.0,
    }),
  );

  const photoFrontMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: photoTex,
      bumpMap: bumpTex,
      bumpScale: 0.022,
      metalness: spec.kind === "bar" ? 0.42 : 0.34,
      roughness: 0.23,
      clearcoat: 0.58,
      clearcoatRoughness: 0.12,
      envMapIntensity: 1.35,
    }),
  );

  const backHallmarkTex = trackTex(createHallmarkBackTexture(spec));
  const backHallmarkMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: backHallmarkTex,
      metalness: 0.92,
      roughness: 0.24,
      clearcoat: 0.25,
    }),
  );

  const root = new THREE.Group();
  const objectGroup = new THREE.Group();
  root.add(objectGroup);

  let baseDistance = 4.2;
  let shadowY = -1.3;
  let shadowScaleX = 2.0;

  if (spec.kind === "bar") {
    const aspect = clamp(photo.aspectRatio, 0.5, 1.8);
    const barH = Math.max(1.48, spec.barDimensions.height);
    const barW = clamp(barH * aspect, 0.88, 1.78);
    const barDepth = Math.max(0.11, spec.barDimensions.depth);
    const bevel = spec.barDimensions.bevel;

    const bodyShape = makeRoundedRectShape(barW, barH, Math.min(barW, barH) * 0.09);
    const bodyGeo = trackGeo(
      new THREE.ExtrudeGeometry(bodyShape, {
        depth: barDepth,
        bevelEnabled: true,
        bevelThickness: bevel,
        bevelSize: bevel,
        bevelSegments: 4,
        curveSegments: 14,
      }),
    );
    bodyGeo.center();
    objectGroup.add(new THREE.Mesh(bodyGeo, goldMat));

    const totalDepth = barDepth + bevel * 2;
    const faceShape = makeRoundedRectShape(barW * 0.96, barH * 0.96, Math.min(barW, barH) * 0.08);
    const frontGeo = trackGeo(new THREE.ShapeGeometry(faceShape, 14));
    normalizePlaneUVs(frontGeo, barW * 0.96, barH * 0.96);
    const frontMesh = new THREE.Mesh(frontGeo, photoFrontMat);
    frontMesh.position.z = totalDepth / 2 + 0.002;
    objectGroup.add(frontMesh);

    const backGeo = trackGeo(new THREE.ShapeGeometry(faceShape, 14));
    normalizePlaneUVs(backGeo, barW * 0.96, barH * 0.96);
    const backMesh = new THREE.Mesh(backGeo, backHallmarkMat);
    backMesh.rotation.y = Math.PI;
    backMesh.position.z = -totalDepth / 2 - 0.002;
    objectGroup.add(backMesh);

    if (spec.hasCertiCard && options.showCertiCard) {
      const sleeveShape = makeRoundedRectShape(barW + 0.28, barH + 0.34, 0.14);
      const sleeveGeo = trackGeo(
        new THREE.ExtrudeGeometry(sleeveShape, {
          depth: totalDepth + 0.06,
          bevelEnabled: true,
          bevelThickness: 0.02,
          bevelSize: 0.02,
          bevelSegments: 3,
          curveSegments: 12,
        }),
      );
      sleeveGeo.center();
      const sleeveMat = trackMat(
        new THREE.MeshPhysicalMaterial({
          color: new THREE.Color("#ffffff"),
          transparent: true,
          opacity: 0.28,
          roughness: 0.06,
          metalness: 0.1,
          clearcoat: 1.0,
          clearcoatRoughness: 0.04,
          ior: 1.48,
          depthWrite: false,
        }),
      );
      objectGroup.add(new THREE.Mesh(sleeveGeo, sleeveMat));
      baseDistance = 4.6;
    } else {
      baseDistance = 4.05;
    }

    shadowY = -barH * 0.58 - 0.24;
    shadowScaleX = barW + 1.0;
  } else if (photo.mode === "cutout") {
    // True double-sided volumetric sculpted 3D mesh from isolated photo silhouette
    const { frontGeo, backGeo, edgeGeo } = buildSculptedCutoutGeometries(
      photo,
      1.92,
      0.26 * photo.reliefDepth,
    );
    trackGeo(frontGeo);
    trackGeo(backGeo);
    trackGeo(edgeGeo);

    objectGroup.add(new THREE.Mesh(frontGeo, photoFrontMat));
    objectGroup.add(new THREE.Mesh(backGeo, goldMat));
    objectGroup.add(new THREE.Mesh(edgeGeo, goldMat));

    baseDistance = 4.15;
    shadowY = -1.24;
    shadowScaleX = 2.05;
  } else {
    // Framed beveled solid-gold showcase slab when photo background is busy
    const aspect = clamp(photo.aspectRatio, 0.65, 1.55);
    const frameH = aspect >= 1 ? 1.8 / aspect : 1.88;
    const frameW = aspect >= 1 ? 1.8 : 1.88 * aspect;
    const pad = 0.12;

    const slabShape = makeRoundedRectShape(frameW + pad * 2, frameH + pad * 2, 0.16);
    const slabGeo = trackGeo(
      new THREE.ExtrudeGeometry(slabShape, {
        depth: 0.14,
        bevelEnabled: true,
        bevelThickness: 0.032,
        bevelSize: 0.032,
        bevelSegments: 4,
        curveSegments: 14,
      }),
    );
    slabGeo.center();
    objectGroup.add(new THREE.Mesh(slabGeo, goldMat));

    const photoPlaneGeo = trackGeo(new THREE.PlaneGeometry(frameW, frameH));
    const frontMesh = new THREE.Mesh(photoPlaneGeo, photoFrontMat);
    frontMesh.position.z = 0.104;
    objectGroup.add(frontMesh);

    const glassGeo = trackGeo(new THREE.PlaneGeometry(frameW, frameH));
    const glassMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color("#ffffff"),
        transparent: true,
        opacity: 0.16,
        roughness: 0.04,
        metalness: 0.05,
        clearcoat: 1.0,
        depthWrite: false,
      }),
    );
    const glassMesh = new THREE.Mesh(glassGeo, glassMat);
    glassMesh.position.z = 0.112;
    objectGroup.add(glassMesh);

    const backGeo = trackGeo(new THREE.PlaneGeometry(frameW, frameH));
    const backMesh = new THREE.Mesh(backGeo, backHallmarkMat);
    backMesh.rotation.y = Math.PI;
    backMesh.position.z = -0.104;
    objectGroup.add(backMesh);

    baseDistance = 4.25;
    shadowY = -(frameH + pad * 2) * 0.56 - 0.24;
    shadowScaleX = frameW + 0.9;
  }

  objectGroup.scale.setScalar(spec.scale);

  const shadowTex = trackTex(createContactShadowTexture());
  const shadowGeo = trackGeo(new THREE.PlaneGeometry(shadowScaleX, shadowScaleX * 0.42));
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
    }),
  );
  const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
  shadowMesh.position.y = shadowY;
  root.add(shadowMesh);

  return {
    group: root,
    baseDistance,
    dispose: () => {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
      for (const t of textures) t.dispose();
    },
  };
}
