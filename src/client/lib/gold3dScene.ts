import * as THREE from "three";
import type { Gold3DSpec, StudioLightPreset } from "../../shared/gold3d";

export interface BuiltGold3DAsset {
  group: THREE.Group;
  baseDistance: number;
  dispose: () => void;
}

export function isWebGLSupported(): boolean {
  if (typeof document === "undefined") {
    return false;
  }
  try {
    const canvas = document.createElement("canvas");
    return Boolean(
      canvas.getContext("webgl2", { failIfMajorPerformanceCaveat: false }) ||
        canvas.getContext("webgl", { failIfMajorPerformanceCaveat: false }),
    );
  } catch {
    return false;
  }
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

function makeWindowedRoundedRectShape(
  outerW: number,
  outerH: number,
  outerR: number,
  innerW: number,
  innerH: number,
  innerR: number,
  innerOffsetY = 0,
): THREE.Shape {
  const shape = makeRoundedRectShape(outerW, outerH, outerR);
  const hw = innerW / 2;
  const hh = innerH / 2;
  const r = Math.min(innerR, hw * 0.45, hh * 0.45);
  const hole = new THREE.Path();
  hole.moveTo(-hw + r, -hh + innerOffsetY);
  hole.lineTo(hw - r, -hh + innerOffsetY);
  hole.quadraticCurveTo(hw, -hh + innerOffsetY, hw, -hh + r + innerOffsetY);
  hole.lineTo(hw, hh - r + innerOffsetY);
  hole.quadraticCurveTo(hw, hh + innerOffsetY, hw - r, hh + innerOffsetY);
  hole.lineTo(-hw + r, hh + innerOffsetY);
  hole.quadraticCurveTo(-hw, hh + innerOffsetY, -hw, hh - r + innerOffsetY);
  hole.lineTo(-hw, -hh + r + innerOffsetY);
  hole.quadraticCurveTo(-hw, -hh + innerOffsetY, -hw + r, -hh + innerOffsetY);
  shape.holes.push(hole);
  return shape;
}

export function createStudioEnvMap(
  renderer: THREE.WebGLRenderer,
  preset: StudioLightPreset,
): THREE.WebGLRenderTarget {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const addPanel = (
    w: number,
    h: number,
    color: string,
    intensity: number,
    pos: [number, number, number],
    lookAt: [number, number, number] = [0, 0, 0],
  ) => {
    const geo = new THREE.PlaneGeometry(w, h);
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color).multiplyScalar(intensity),
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.lookAt(lookAt[0], lookAt[1], lookAt[2]);
    envScene.add(mesh);
    geometries.push(geo);
    materials.push(mat);
  };

  if (preset === "obsidian") {
    envScene.background = new THREE.Color("#141112");
    addPanel(14, 4.5, "#fff4e2", 4.2, [0, 6.5, 4]);
    addPanel(6, 10, "#f9e3c6", 2.4, [-6.5, 1.5, 4]);
    addPanel(5, 9, "#e4b4ad", 2.8, [6.5, 1.2, 3.5]); // Signature Karatku rose-gold rim
    addPanel(10, 3.5, "#fffdf8", 3.6, [0, 1.5, 8]);
    addPanel(12, 3.5, "#c5b6af", 1.1, [0, -5.5, 3]);
    addPanel(10, 8, "#262022", 0.5, [0, 0, -8]);
    addPanel(8, 2.2, "#ffd9a0", 3.1, [0, 5.2, -5.5]);
  } else if (preset === "champagne") {
    envScene.background = new THREE.Color("#2b231d");
    addPanel(16, 6, "#fff5de", 4.8, [0, 6.5, 4.5]);
    addPanel(8, 10, "#f9d8a5", 3.1, [-6, 1, 3.5]);
    addPanel(8, 10, "#f4c9bc", 2.9, [6, 1, 3.5]);
    addPanel(12, 6, "#fff9ec", 3.4, [0, 2, 8]);
    addPanel(12, 4, "#dfc298", 1.8, [0, -5, 4]);
    addPanel(12, 8, "#f0d4b0", 1.6, [0, 2, -8]);
  } else {
    // gallery: crisp neutral museum daylight
    envScene.background = new THREE.Color("#32363a");
    addPanel(16, 6, "#ffffff", 4.6, [0, 7, 3.5]);
    addPanel(9, 10, "#eef3f8", 3.2, [-6.5, 1.5, 4]);
    addPanel(9, 10, "#fff2ea", 2.8, [6.5, 1.5, 4]);
    addPanel(14, 7, "#ffffff", 3.2, [0, 2, 8]);
    addPanel(12, 5, "#d8dbe0", 1.8, [0, -5.5, 3]);
    addPanel(12, 9, "#e8ebef", 2.1, [0, 3, -8]);
  }

  const target = pmrem.fromScene(envScene, 0.04);

  for (const g of geometries) g.dispose();
  for (const m of materials) m.dispose();
  pmrem.dispose();

  return target;
}

function drawDiamondEmblem(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  strokeStyle: string,
  fillStyle?: string,
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.beginPath();
  ctx.moveTo(0, -size);
  ctx.lineTo(size * 0.72, 0);
  ctx.lineTo(0, size);
  ctx.lineTo(-size * 0.72, 0);
  ctx.closePath();
  if (fillStyle) {
    ctx.fillStyle = fillStyle;
    ctx.fill();
  }
  ctx.strokeStyle = strokeStyle;
  ctx.lineWidth = Math.max(2, size * 0.09);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(0, -size * 0.56);
  ctx.lineTo(size * 0.4, 0);
  ctx.lineTo(0, size * 0.56);
  ctx.lineTo(-size * 0.4, 0);
  ctx.closePath();
  ctx.lineWidth = Math.max(1.5, size * 0.05);
  ctx.stroke();
  ctx.restore();
}

function createBarFaceTextures(spec: Gold3DSpec, side: "front" | "back"): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const w = 512;
  const h = 768;

  // Color map
  const colorCanvas = document.createElement("canvas");
  colorCanvas.width = w;
  colorCanvas.height = h;
  const ctx = colorCanvas.getContext("2d")!;

  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, spec.secondaryHex);
  grad.addColorStop(0.45, spec.primaryHex);
  grad.addColorStop(1, "#c89635");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle vertical brushed metallic hairlines
  for (let i = 0; i < 420; i++) {
    const x = (i * 19.7) % w;
    const alpha = 0.03 + ((i * 7) % 10) * 0.005;
    ctx.fillStyle = i % 2 === 0 ? `rgba(255,250,235,${alpha})` : `rgba(110,78,20,${alpha})`;
    ctx.fillRect(x, 0, 1.2, h);
  }

  // Bump map (white = raised, dark = engraved recess)
  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bCtx = bumpCanvas.getContext("2d")!;
  bCtx.fillStyle = "#c8c8c8";
  bCtx.fillRect(0, 0, w, h);

  // Roughness map (darker = mirror polished, lighter = frosted satin engraving)
  const roughCanvas = document.createElement("canvas");
  roughCanvas.width = w;
  roughCanvas.height = h;
  const rCtx = roughCanvas.getContext("2d")!;
  rCtx.fillStyle = "#363636";
  rCtx.fillRect(0, 0, w, h);

  const stampBorder = (c: CanvasRenderingContext2D, color: string, lineWidth: number, pad: number) => {
    c.save();
    c.strokeStyle = color;
    c.lineWidth = lineWidth;
    const rad = 36;
    c.beginPath();
    c.moveTo(pad + rad, pad);
    c.lineTo(w - pad - rad, pad);
    c.quadraticCurveTo(w - pad, pad, w - pad, pad + rad);
    c.lineTo(w - pad, h - pad - rad);
    c.quadraticCurveTo(w - pad, h - pad, w - pad - rad, h - pad);
    c.lineTo(pad + rad, h - pad);
    c.quadraticCurveTo(pad, h - pad, pad, h - pad - rad);
    c.lineTo(pad, pad + rad);
    c.quadraticCurveTo(pad, pad, pad + rad, pad);
    c.closePath();
    c.stroke();
    c.restore();
  };

  stampBorder(ctx, "rgba(112, 75, 16, 0.55)", 4, 34);
  stampBorder(ctx, "rgba(255, 245, 210, 0.45)", 2, 42);
  stampBorder(bCtx, "#6a6a6a", 6, 34);
  stampBorder(rCtx, "#9c9c9c", 6, 34);

  if (side === "front") {
    drawDiamondEmblem(ctx, w / 2, 168, 52, "rgba(92,62,14,0.78)", "rgba(255,244,205,0.22)");
    drawDiamondEmblem(bCtx, w / 2, 168, 52, "#4a4a4a");
    drawDiamondEmblem(rCtx, w / 2, 168, 52, "#a8a8a8");

    const drawText = (
      text: string,
      y: number,
      font: string,
      color: string,
      bumpColor: string,
      roughColor: string,
    ) => {
      ctx.font = font;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "rgba(255,248,220,0.45)";
      ctx.fillText(text, w / 2, y + 2);
      ctx.fillStyle = color;
      ctx.fillText(text, w / 2, y);

      bCtx.font = font;
      bCtx.textAlign = "center";
      bCtx.textBaseline = "middle";
      bCtx.fillStyle = bumpColor;
      bCtx.fillText(text, w / 2, y);

      rCtx.font = font;
      rCtx.textAlign = "center";
      rCtx.textBaseline = "middle";
      rCtx.fillStyle = roughColor;
      rCtx.fillText(text, w / 2, y);
    };

    drawText(spec.engravings.brandLine, 275, "700 44px -apple-system, BlinkMacSystemFont, sans-serif", "rgba(74,48,10,0.88)", "#3a3a3a", "#b0b0b0");
    drawText("FINE GOLD", 358, "600 28px -apple-system, BlinkMacSystemFont, sans-serif", "rgba(86,58,12,0.80)", "#4c4c4c", "#a0a0a0");
    drawText(spec.engravings.finenessLine, 412, "700 50px -apple-system, BlinkMacSystemFont, sans-serif", "rgba(74,48,10,0.86)", "#383838", "#adadad");

    // Divider line
    ctx.fillStyle = "rgba(92,62,14,0.45)";
    ctx.fillRect(120, 476, w - 240, 2);

    drawText(spec.engravings.weightLine, 545, "700 68px -apple-system, BlinkMacSystemFont, sans-serif", "rgba(68,44,8,0.92)", "#2e2e2e", "#b5b5b5");
    drawText(spec.engravings.serialLine, 668, "600 24px ui-monospace, SFMono-Regular, monospace", "rgba(82,56,12,0.75)", "#505050", "#9e9e9e");
  } else {
    // Back bullion face: subtle guilloche diamond grid + hallmark
    ctx.save();
    ctx.strokeStyle = "rgba(96, 65, 14, 0.24)";
    ctx.lineWidth = 1.5;
    for (let y = 80; y < h - 80; y += 52) {
      for (let x = 80; x < w - 80; x += 52) {
        ctx.beginPath();
        ctx.moveTo(x, y - 22);
        ctx.lineTo(x + 22, y);
        ctx.lineTo(x, y + 22);
        ctx.lineTo(x - 22, y);
        ctx.closePath();
        ctx.stroke();
      }
    }
    ctx.restore();

    ctx.fillStyle = "rgba(74,48,10,0.82)";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "700 32px -apple-system, BlinkMacSystemFont, sans-serif";
    ctx.fillText(spec.engravings.brandLine, w / 2, h / 2 - 22);
    ctx.font = "600 24px ui-monospace, SFMono-Regular, monospace";
    ctx.fillText(spec.engravings.finenessLine, w / 2, h / 2 + 24);
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  return { map, bumpMap, roughnessMap };
}

function createCertiCardTextures(spec: Gold3DSpec): {
  frontMap: THREE.CanvasTexture;
  backMap: THREE.CanvasTexture;
} {
  const w = 512;
  const h = 768;

  const drawCardBase = (ctx: CanvasRenderingContext2D) => {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, spec.cardPrimaryHex);
    grad.addColorStop(0.55, "#171416");
    grad.addColorStop(1, spec.cardPrimaryHex);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle guilloche lattice
    ctx.strokeStyle = `${spec.cardAccentHex}24`;
    ctx.lineWidth = 1.2;
    for (let y = 0; y < h; y += 64) {
      for (let x = 0; x < w; x += 64) {
        ctx.beginPath();
        ctx.moveTo(x + 32, y);
        ctx.lineTo(x + 64, y + 32);
        ctx.lineTo(x + 32, y + 64);
        ctx.lineTo(x, y + 32);
        ctx.closePath();
        ctx.stroke();
      }
    }

    // Metallic foil frame
    ctx.strokeStyle = spec.cardAccentHex;
    ctx.lineWidth = 4;
    ctx.strokeRect(20, 20, w - 40, h - 40);
  };

  // Front
  const frontCanvas = document.createElement("canvas");
  frontCanvas.width = w;
  frontCanvas.height = h;
  const fCtx = frontCanvas.getContext("2d")!;
  drawCardBase(fCtx);

  fCtx.fillStyle = spec.cardAccentHex;
  fCtx.fillRect(20, 20, w - 40, 108);
  fCtx.fillStyle = "#161213";
  fCtx.textAlign = "center";
  fCtx.textBaseline = "middle";
  fCtx.font = "800 40px -apple-system, BlinkMacSystemFont, sans-serif";
  fCtx.fillText(spec.brandTitle, w / 2, 74);

  // Bottom readout under bar window
  fCtx.fillStyle = spec.cardAccentHex;
  fCtx.font = "700 32px -apple-system, BlinkMacSystemFont, sans-serif";
  fCtx.fillText(`${spec.engravings.weightLine} · ${spec.karatText}`, w / 2, 658);
  fCtx.fillStyle = "rgba(245,245,246,0.72)";
  fCtx.font = "500 20px ui-monospace, SFMono-Regular, monospace";
  fCtx.fillText("CERTICARD · SEALED ASSAY", w / 2, 704);

  // Back
  const backCanvas = document.createElement("canvas");
  backCanvas.width = w;
  backCanvas.height = h;
  const bCtx = backCanvas.getContext("2d")!;
  drawCardBase(bCtx);

  bCtx.fillStyle = spec.cardAccentHex;
  bCtx.textAlign = "center";
  bCtx.textBaseline = "middle";
  bCtx.font = "700 34px -apple-system, BlinkMacSystemFont, sans-serif";
  bCtx.fillText("CERTIFICATE OF ASSAY", w / 2, 128);

  bCtx.fillStyle = "rgba(245,245,246,0.82)";
  bCtx.font = "500 22px -apple-system, BlinkMacSystemFont, sans-serif";
  bCtx.fillText(spec.brandTitle, w / 2, 224);
  bCtx.fillText(`Weight: ${spec.engravings.weightLine}`, w / 2, 272);
  bCtx.fillText(`Purity: ${spec.engravings.finenessLine} (${spec.karatText})`, w / 2, 318);

  // Simulated authenticity security strip
  const stripGrad = bCtx.createLinearGradient(86, 430, w - 86, 490);
  stripGrad.addColorStop(0, "#7b838a");
  stripGrad.addColorStop(0.28, "#f0d9cf");
  stripGrad.addColorStop(0.55, "#b7d8ce");
  stripGrad.addColorStop(0.82, "#f3dc9c");
  stripGrad.addColorStop(1, "#858a91");
  bCtx.fillStyle = stripGrad;
  bCtx.fillRect(86, 430, w - 172, 68);
  bCtx.fillStyle = "#18181b";
  bCtx.font = "700 18px ui-monospace, SFMono-Regular, monospace";
  bCtx.fillText("VERIFIED · KARATKU VAULT", w / 2, 465);

  // Serial box
  bCtx.fillStyle = "rgba(255,255,255,0.92)";
  bCtx.fillRect(96, 560, w - 192, 84);
  bCtx.fillStyle = "#18181b";
  bCtx.font = "700 26px ui-monospace, SFMono-Regular, monospace";
  bCtx.fillText(spec.engravings.serialLine, w / 2, 603);

  const frontMap = new THREE.CanvasTexture(frontCanvas);
  frontMap.colorSpace = THREE.SRGBColorSpace;
  frontMap.anisotropy = 4;

  const backMap = new THREE.CanvasTexture(backCanvas);
  backMap.colorSpace = THREE.SRGBColorSpace;
  backMap.anisotropy = 4;
  return { frontMap, backMap };
}

function createCoinFaceTexture(spec: Gold3DSpec): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;

  const grad = ctx.createRadialGradient(size * 0.4, size * 0.35, 30, size / 2, size / 2, size * 0.5);
  grad.addColorStop(0, spec.secondaryHex);
  grad.addColorStop(0.7, spec.primaryHex);
  grad.addColorStop(1, "#a77c2f");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = "rgba(82,56,12,0.52)";
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size * 0.44, 0, Math.PI * 2);
  ctx.stroke();

  ctx.setLineDash([8, 8]);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size * 0.39, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  drawDiamondEmblem(ctx, size / 2, size * 0.38, 48, "rgba(74,48,10,0.75)", "rgba(255,245,215,0.25)");

  ctx.fillStyle = "rgba(70,46,8,0.88)";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "700 44px -apple-system, BlinkMacSystemFont, sans-serif";
  ctx.fillText(spec.engravings.weightLine, size / 2, size * 0.62);
  ctx.font = "600 28px ui-monospace, SFMono-Regular, monospace";
  ctx.fillText(spec.engravings.hallmarkLine, size / 2, size * 0.72);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 10, size / 2, size / 2, size / 2);
  grad.addColorStop(0, "rgba(0, 0, 0, 0.46)");
  grad.addColorStop(0.55, "rgba(0, 0, 0, 0.16)");
  grad.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}

function normalizeShapePlaneUVs(geometry: THREE.BufferGeometry, width: number, height: number) {
  const pos = geometry.attributes.position;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    uv[i * 2] = (x + width / 2) / width;
    uv[i * 2 + 1] = (y + height / 2) / height;
  }
  geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
}

export function buildGold3DAssetGroup(
  spec: Gold3DSpec,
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

  const primaryGoldMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(spec.primaryHex),
      metalness: spec.metalness,
      roughness: spec.roughness,
      clearcoat: spec.kind === "bar" ? 0.25 : 0.4,
      clearcoatRoughness: spec.kind === "bar" ? 0.18 : 0.08,
      reflectivity: 1.0,
    }),
  );

  const secondaryGoldMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(spec.secondaryHex),
      metalness: spec.metalness,
      roughness: Math.max(0.1, spec.roughness - 0.04),
      clearcoat: 0.42,
      clearcoatRoughness: 0.08,
    }),
  );

  const diamondMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#f8fcff"),
      metalness: 0.22,
      roughness: 0.02,
      transparent: true,
      opacity: 0.88,
      ior: 2.417,
      reflectivity: 1.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      envMapIntensity: 2.3,
      iridescence: 0.65,
      iridescenceIOR: 1.8,
    }),
  );

  const root = new THREE.Group();
  const objectGroup = new THREE.Group();
  root.add(objectGroup);

  let baseDistance = 4.25;
  let shadowY = -1.28;
  let shadowScaleX = 2.0;

  if (spec.kind === "bar") {
    const { width, height, depth, bevel } = spec.barDimensions;
    const cornerRadius = Math.min(width, height) * 0.12;
    const barShape = makeRoundedRectShape(width, height, cornerRadius);
    const barGeo = trackGeo(
      new THREE.ExtrudeGeometry(barShape, {
        depth,
        bevelEnabled: true,
        bevelThickness: bevel,
        bevelSize: bevel,
        bevelSegments: 5,
        curveSegments: 16,
      }),
    );
    barGeo.center();
    const barMesh = new THREE.Mesh(barGeo, primaryGoldMat);
    objectGroup.add(barMesh);

    const totalDepth = depth + bevel * 2;
    const faceShape = makeRoundedRectShape(
      width * 0.96,
      height * 0.96,
      cornerRadius * 0.9,
    );

    const frontFaceTex = createBarFaceTextures(spec, "front");
    trackTex(frontFaceTex.map);
    trackTex(frontFaceTex.bumpMap);
    trackTex(frontFaceTex.roughnessMap);

    const frontFaceGeo = trackGeo(new THREE.ShapeGeometry(faceShape, 16));
    normalizeShapePlaneUVs(frontFaceGeo, width * 0.96, height * 0.96);
    const frontFaceMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        map: frontFaceTex.map,
        bumpMap: frontFaceTex.bumpMap,
        bumpScale: 0.015,
        roughnessMap: frontFaceTex.roughnessMap,
        metalness: spec.metalness,
        roughness: 0.28,
        clearcoat: 0.18,
        clearcoatRoughness: 0.22,
      }),
    );
    const frontFaceMesh = new THREE.Mesh(frontFaceGeo, frontFaceMat);
    frontFaceMesh.position.z = totalDepth / 2 + 0.002;
    objectGroup.add(frontFaceMesh);

    const backFaceTex = createBarFaceTextures(spec, "back");
    trackTex(backFaceTex.map);
    trackTex(backFaceTex.bumpMap);
    trackTex(backFaceTex.roughnessMap);

    const backFaceGeo = trackGeo(new THREE.ShapeGeometry(faceShape, 16));
    normalizeShapePlaneUVs(backFaceGeo, width * 0.96, height * 0.96);
    const backFaceMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        map: backFaceTex.map,
        bumpMap: backFaceTex.bumpMap,
        bumpScale: 0.01,
        roughnessMap: backFaceTex.roughnessMap,
        metalness: spec.metalness,
        roughness: 0.26,
      }),
    );
    const backFaceMesh = new THREE.Mesh(backFaceGeo, backFaceMat);
    backFaceMesh.rotation.y = Math.PI;
    backFaceMesh.position.z = -totalDepth / 2 - 0.002;
    objectGroup.add(backFaceMesh);

    if (spec.hasCertiCard && options.showCertiCard) {
      const cardW = Math.max(1.82, width + 0.86);
      const cardH = Math.max(2.68, height + 1.12);
      const cardDepth = 0.065;
      const winW = width + bevel * 2 + 0.08;
      const winH = height + bevel * 2 + 0.08;
      const windowOffsetY = 0.06;

      barMesh.position.y = windowOffsetY;
      frontFaceMesh.position.y = windowOffsetY;
      backFaceMesh.position.y = windowOffsetY;

      const cardShape = makeWindowedRoundedRectShape(
        cardW,
        cardH,
        0.16,
        winW,
        winH,
        cornerRadius + bevel,
        windowOffsetY,
      );
      const cardGeo = trackGeo(
        new THREE.ExtrudeGeometry(cardShape, {
          depth: cardDepth,
          bevelEnabled: true,
          bevelThickness: 0.012,
          bevelSize: 0.012,
          bevelSegments: 3,
          curveSegments: 14,
        }),
      );
      cardGeo.center();

      const cardBodyMat = trackMat(
        new THREE.MeshPhysicalMaterial({
          color: new THREE.Color(spec.cardPrimaryHex),
          roughness: 0.35,
          metalness: 0.22,
          clearcoat: 0.65,
          clearcoatRoughness: 0.18,
        }),
      );
      const cardMesh = new THREE.Mesh(cardGeo, cardBodyMat);
      objectGroup.add(cardMesh);

      const { frontMap, backMap } = createCertiCardTextures(spec);
      trackTex(frontMap);
      trackTex(backMap);

      const decalShape = makeWindowedRoundedRectShape(
        cardW * 0.99,
        cardH * 0.99,
        0.15,
        winW,
        winH,
        cornerRadius + bevel,
        windowOffsetY,
      );
      const frontDecalGeo = trackGeo(new THREE.ShapeGeometry(decalShape, 14));
      normalizeShapePlaneUVs(frontDecalGeo, cardW, cardH);
      const frontDecalMat = trackMat(
        new THREE.MeshPhysicalMaterial({
          map: frontMap,
          roughness: 0.3,
          metalness: 0.18,
          clearcoat: 0.72,
          clearcoatRoughness: 0.14,
        }),
      );
      const frontDecal = new THREE.Mesh(frontDecalGeo, frontDecalMat);
      frontDecal.position.z = cardDepth / 2 + 0.014;
      objectGroup.add(frontDecal);

      const backDecalGeo = trackGeo(new THREE.ShapeGeometry(decalShape, 14));
      normalizeShapePlaneUVs(backDecalGeo, cardW, cardH);
      const backDecalMat = trackMat(
        new THREE.MeshPhysicalMaterial({
          map: backMap,
          roughness: 0.32,
          metalness: 0.15,
          clearcoat: 0.65,
          clearcoatRoughness: 0.16,
        }),
      );
      const backDecal = new THREE.Mesh(backDecalGeo, backDecalMat);
      backDecal.rotation.y = Math.PI;
      backDecal.position.z = -cardDepth / 2 - 0.014;
      objectGroup.add(backDecal);

      // Crystal-clear blister capsule framing the sealed gold ingot
      const capsuleShape = makeRoundedRectShape(winW + 0.03, winH + 0.03, cornerRadius + bevel + 0.02);
      const capsuleDepth = Math.max(totalDepth + 0.05, 0.18);
      const capsuleGeo = trackGeo(
        new THREE.ExtrudeGeometry(capsuleShape, {
          depth: capsuleDepth,
          bevelEnabled: true,
          bevelThickness: 0.022,
          bevelSize: 0.022,
          bevelSegments: 4,
          curveSegments: 14,
        }),
      );
      capsuleGeo.center();
      const capsuleMat = trackMat(
        new THREE.MeshPhysicalMaterial({
          color: new THREE.Color("#ffffff"),
          transparent: true,
          opacity: 0.34,
          roughness: 0.06,
          metalness: 0.08,
          clearcoat: 1.0,
          clearcoatRoughness: 0.05,
          ior: 1.48,
          depthWrite: false,
        }),
      );
      const capsuleMesh = new THREE.Mesh(capsuleGeo, capsuleMat);
      capsuleMesh.position.y = windowOffsetY;
      objectGroup.add(capsuleMesh);

      baseDistance = 4.95;
      shadowY = -1.68;
      shadowScaleX = 2.4;
    } else {
      baseDistance = 4.05;
      shadowY = -height * 0.62 - 0.25;
      shadowScaleX = width + 1.05;
    }
  } else if (spec.kind === "ring") {
    // Comfort-fit domed ring profile revolved around Y axis
    const pts: THREE.Vector2[] = [
      new THREE.Vector2(0.76, -0.17),
      new THREE.Vector2(0.84, -0.2),
      new THREE.Vector2(0.92, -0.16),
      new THREE.Vector2(0.96, -0.07),
      new THREE.Vector2(0.97, 0),
      new THREE.Vector2(0.96, 0.07),
      new THREE.Vector2(0.92, 0.16),
      new THREE.Vector2(0.84, 0.2),
      new THREE.Vector2(0.76, 0.17),
      new THREE.Vector2(0.72, 0.07),
      new THREE.Vector2(0.72, -0.07),
      new THREE.Vector2(0.76, -0.17),
    ];
    const bandGeo = trackGeo(new THREE.LatheGeometry(pts, 72));
    const bandMesh = new THREE.Mesh(bandGeo, primaryGoldMat);
    objectGroup.add(bandMesh);

    if (spec.finish === "two_tone") {
      const inlayGeo = trackGeo(new THREE.TorusGeometry(0.965, 0.048, 20, 72));
      const inlayMesh = new THREE.Mesh(inlayGeo, secondaryGoldMat);
      inlayMesh.rotation.x = Math.PI / 2;
      objectGroup.add(inlayMesh);
    }

    // 4-prong gallery crown + faceted crystal stone
    const gallery = new THREE.Group();
    gallery.position.set(0, 0, 1.02);

    const colletGeo = trackGeo(new THREE.CylinderGeometry(0.24, 0.15, 0.16, 24));
    colletGeo.rotateX(Math.PI / 2);
    const colletMesh = new THREE.Mesh(colletGeo, secondaryGoldMat);
    colletMesh.position.z = -0.02;
    gallery.add(colletMesh);

    const prongGeo = trackGeo(new THREE.CylinderGeometry(0.026, 0.032, 0.34, 12));
    prongGeo.rotateX(Math.PI / 2);
    const prongOffsets: [number, number][] = [
      [0.145, 0.145],
      [-0.145, 0.145],
      [0.145, -0.145],
      [-0.145, -0.145],
    ];
    for (const [px, py] of prongOffsets) {
      const prong = new THREE.Mesh(prongGeo, secondaryGoldMat);
      prong.position.set(px, py, 0.09);
      gallery.add(prong);
    }

    const gemCrownGeo = trackGeo(new THREE.OctahedronGeometry(0.22, 1));
    const gem = new THREE.Mesh(gemCrownGeo, diamondMat);
    gem.position.z = 0.14;
    gem.scale.set(1, 1, 0.72);
    gallery.add(gem);

    objectGroup.add(gallery);
    objectGroup.rotation.x = 0.72;
    objectGroup.rotation.y = -0.35;
    baseDistance = 3.9;
    shadowY = -1.2;
    shadowScaleX = 2.0;
  } else if (spec.kind === "bracelet") {
    // Sculpted oval hinged bangle
    const curvePts: THREE.Vector3[] = [];
    const segs = 48;
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      curvePts.push(new THREE.Vector3(Math.cos(a) * 1.18, Math.sin(a) * 0.92, 0));
    }
    const ovalCurve = new THREE.CatmullRomCurve3(curvePts, true);
    const bangleGeo = trackGeo(new THREE.TubeGeometry(ovalCurve, 96, 0.125, 24, true));
    const bangleMesh = new THREE.Mesh(bangleGeo, primaryGoldMat);
    bangleMesh.scale.set(1, 1, 1.35);
    objectGroup.add(bangleMesh);

    // Clasp collar seam
    const claspGeo = trackGeo(new THREE.CylinderGeometry(0.165, 0.165, 0.16, 24));
    const clasp = new THREE.Mesh(claspGeo, secondaryGoldMat);
    clasp.position.set(1.18, 0, 0);
    clasp.scale.set(1, 1, 1.3);
    objectGroup.add(clasp);

    // 6 recessed accent studs around the bangle
    const studGeo = trackGeo(new THREE.SphereGeometry(0.052, 16, 16));
    for (let i = 0; i < 6; i++) {
      const angle = (i / 6) * Math.PI * 2 + Math.PI / 6;
      const stud = new THREE.Mesh(studGeo, i % 2 === 0 ? secondaryGoldMat : diamondMat);
      stud.position.set(Math.cos(angle) * 1.29, Math.sin(angle) * 1.01, 0);
      objectGroup.add(stud);
    }

    objectGroup.rotation.x = 0.65;
    objectGroup.rotation.z = 0.18;
    baseDistance = 4.4;
    shadowY = -1.25;
    shadowScaleX = 2.5;
  } else if (spec.kind === "necklace") {
    // Graceful catenary curve populated with 44 alternating interlocked oval links
    const curvePts: THREE.Vector3[] = [];
    const totalPts = 24;
    for (let i = 0; i <= totalPts; i++) {
      const t = i / totalPts;
      const angle = Math.PI * 0.14 + t * Math.PI * 1.72;
      const x = Math.sin(angle) * 0.96;
      const y = Math.cos(angle) * 0.92 - 0.14;
      const z = Math.sin(t * Math.PI) * 0.12;
      curvePts.push(new THREE.Vector3(x, y, z));
    }
    const chainCurve = new THREE.CatmullRomCurve3(curvePts, false);
    const linkCount = 44;
    const linkGeo = trackGeo(new THREE.TorusGeometry(0.072, 0.022, 12, 20));
    linkGeo.scale(1.42, 0.88, 1);

    for (let i = 0; i < linkCount; i++) {
      const t = i / (linkCount - 1);
      const pos = chainCurve.getPoint(t);
      const tangent = chainCurve.getTangent(t);
      const linkMat = spec.finish === "two_tone" && i % 2 === 1 ? secondaryGoldMat : primaryGoldMat;
      const link = new THREE.Mesh(linkGeo, linkMat);
      link.position.copy(pos);
      link.lookAt(pos.clone().add(tangent));
      link.rotateZ(i % 2 === 0 ? 0 : Math.PI / 2);
      objectGroup.add(link);
    }

    // Spring clasp ring at the top apex
    const claspGeo = trackGeo(new THREE.TorusGeometry(0.11, 0.028, 14, 24));
    const claspMesh = new THREE.Mesh(claspGeo, secondaryGoldMat);
    claspMesh.position.set(0, 0.88, 0);
    objectGroup.add(claspMesh);

    // Sculpted teardrop charm at the bottom apex
    const dropShape = new THREE.Shape();
    dropShape.moveTo(0, 0.24);
    dropShape.bezierCurveTo(0.18, 0.04, 0.22, -0.2, 0, -0.32);
    dropShape.bezierCurveTo(-0.22, -0.2, -0.18, 0.04, 0, 0.24);
    const dropGeo = trackGeo(
      new THREE.ExtrudeGeometry(dropShape, {
        depth: 0.09,
        bevelEnabled: true,
        bevelSize: 0.025,
        bevelThickness: 0.025,
        bevelSegments: 4,
      }),
    );
    dropGeo.center();
    const dropMesh = new THREE.Mesh(dropGeo, primaryGoldMat);
    dropMesh.position.set(0, -1.16, 0.06);
    objectGroup.add(dropMesh);

    const dropGemGeo = trackGeo(new THREE.OctahedronGeometry(0.085, 0));
    const dropGem = new THREE.Mesh(dropGemGeo, diamondMat);
    dropGem.position.set(0, -1.2, 0.14);
    objectGroup.add(dropGem);

    baseDistance = 4.55;
    shadowY = -1.62;
    shadowScaleX = 2.0;
  } else if (spec.kind === "pendant") {
    // Oval beveled medallion frame with recessed plaque & diamond emblem
    const outerShape = new THREE.Shape();
    outerShape.absellipse(0, 0, 0.78, 1.02, 0, Math.PI * 2, false, 0);
    const outerGeo = trackGeo(
      new THREE.ExtrudeGeometry(outerShape, {
        depth: 0.14,
        bevelEnabled: true,
        bevelThickness: 0.05,
        bevelSize: 0.045,
        bevelSegments: 5,
        curveSegments: 48,
      }),
    );
    outerGeo.center();
    const bodyMesh = new THREE.Mesh(outerGeo, primaryGoldMat);
    objectGroup.add(bodyMesh);

    // Raised sunburst diamond emblem
    const diamondShape = new THREE.Shape();
    diamondShape.moveTo(0, 0.44);
    diamondShape.lineTo(0.28, 0);
    diamondShape.lineTo(0, -0.44);
    diamondShape.lineTo(-0.28, 0);
    diamondShape.closePath();
    const emblemGeo = trackGeo(
      new THREE.ExtrudeGeometry(diamondShape, {
        depth: 0.045,
        bevelEnabled: true,
        bevelThickness: 0.02,
        bevelSize: 0.015,
        bevelSegments: 3,
      }),
    );
    emblemGeo.center();
    const emblemMesh = new THREE.Mesh(emblemGeo, secondaryGoldMat);
    emblemMesh.position.z = 0.13;
    objectGroup.add(emblemMesh);

    const centerGemGeo = trackGeo(new THREE.OctahedronGeometry(0.14, 1));
    const centerGem = new THREE.Mesh(centerGemGeo, diamondMat);
    centerGem.position.z = 0.19;
    centerGem.scale.set(1, 1, 0.55);
    objectGroup.add(centerGem);

    // Engraved reverse coin texture
    const coinTex = trackTex(createCoinFaceTexture(spec));
    const backDiscGeo = trackGeo(new THREE.CircleGeometry(0.66, 48));
    const backDiscMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        map: coinTex,
        metalness: spec.metalness,
        roughness: 0.25,
      }),
    );
    const backDisc = new THREE.Mesh(backDiscGeo, backDiscMat);
    backDisc.rotation.y = Math.PI;
    backDisc.scale.set(0.95, 1.24, 1);
    backDisc.position.z = -0.125;
    objectGroup.add(backDisc);

    // Contoured bail loop at top
    const bailGeo = trackGeo(new THREE.TorusGeometry(0.19, 0.052, 16, 32));
    bailGeo.scale(0.82, 1.25, 1);
    const bailMesh = new THREE.Mesh(bailGeo, primaryGoldMat);
    bailMesh.position.set(0, 1.18, 0);
    bailMesh.rotation.y = Math.PI / 2;
    objectGroup.add(bailMesh);

    baseDistance = 4.55;
    shadowY = -1.48;
    shadowScaleX = 1.9;
  } else if (spec.kind === "earrings") {
    const buildHoop = (side: -1 | 1) => {
      const hoopGroup = new THREE.Group();
      const hoopGeo = trackGeo(new THREE.TorusGeometry(0.56, 0.088, 22, 48, Math.PI * 1.65));
      const hoop = new THREE.Mesh(hoopGeo, primaryGoldMat);
      hoop.rotation.z = Math.PI * 0.68;
      hoopGroup.add(hoop);

      const postGeo = trackGeo(new THREE.CylinderGeometry(0.025, 0.025, 0.42, 12));
      postGeo.rotateZ(Math.PI / 2);
      const post = new THREE.Mesh(postGeo, secondaryGoldMat);
      post.position.set(0, 0.52, 0);
      hoopGroup.add(post);

      const charmRingGeo = trackGeo(new THREE.TorusGeometry(0.1, 0.022, 12, 20));
      const charmRing = new THREE.Mesh(charmRingGeo, secondaryGoldMat);
      charmRing.position.set(0, -0.62, 0);
      hoopGroup.add(charmRing);

      const gemDropGeo = trackGeo(new THREE.OctahedronGeometry(0.16, 1));
      const gemDrop = new THREE.Mesh(gemDropGeo, diamondMat);
      gemDrop.position.set(0, -0.82, 0);
      gemDrop.scale.set(0.82, 1.28, 0.82);
      hoopGroup.add(gemDrop);

      hoopGroup.position.set(side * 0.68, 0.08, 0);
      hoopGroup.rotation.y = side * -0.34;
      hoopGroup.rotation.z = side * -0.06;
      return hoopGroup;
    };

    objectGroup.add(buildHoop(-1));
    objectGroup.add(buildHoop(1));
    baseDistance = 4.3;
    shadowY = -1.25;
    shadowScaleX = 2.4;
  } else {
    // medallion (minted gold coin)
    const coinGeo = trackGeo(new THREE.CylinderGeometry(1.06, 1.06, 0.16, 64));
    coinGeo.rotateX(Math.PI / 2);
    const coinMesh = new THREE.Mesh(coinGeo, primaryGoldMat);
    objectGroup.add(coinMesh);

    const rimGeo = trackGeo(new THREE.TorusGeometry(1.04, 0.048, 20, 64));
    const frontRim = new THREE.Mesh(rimGeo, secondaryGoldMat);
    frontRim.position.z = 0.08;
    objectGroup.add(frontRim);
    const backRim = new THREE.Mesh(rimGeo, secondaryGoldMat);
    backRim.position.z = -0.08;
    objectGroup.add(backRim);

    const faceTex = trackTex(createCoinFaceTexture(spec));
    const faceMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        map: faceTex,
        metalness: spec.metalness,
        roughness: 0.24,
        clearcoat: 0.22,
      }),
    );
    const discGeo = trackGeo(new THREE.CircleGeometry(1.02, 64));
    const frontDisc = new THREE.Mesh(discGeo, faceMat);
    frontDisc.position.z = 0.082;
    objectGroup.add(frontDisc);

    const backDisc = new THREE.Mesh(discGeo, faceMat);
    backDisc.rotation.y = Math.PI;
    backDisc.position.z = -0.082;
    objectGroup.add(backDisc);

    baseDistance = 4.05;
    shadowY = -1.35;
    shadowScaleX = 2.1;
  }

  objectGroup.scale.setScalar(spec.scale);

  // Soft contact shadow grounded beneath object
  const shadowTex = trackTex(createContactShadowTexture());
  const shadowGeo = trackGeo(new THREE.PlaneGeometry(shadowScaleX, shadowScaleX * 0.42));
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.55,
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
