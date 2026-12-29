import * as THREE from "three";
import {
  computeJewelryBoxLayout,
  type Gold3DSpec,
  type JewelryBoxLayout,
} from "../../shared/gold3d";
import { buildPhoto3DAssetGroup, type Photo3DData } from "./gold3dPhoto";
import { buildGold3DAssetGroup } from "./gold3dScene";

export interface JewelryBoxItemInput {
  assetId: string;
  spec: Gold3DSpec;
}

export interface JewelryBoxSlotAnchor {
  group: THREE.Group;
  baseY: number;
  localPos: THREE.Vector3;
}

export interface BuiltJewelryBoxScene {
  group: THREE.Group;
  layout: JewelryBoxLayout;
  slotAnchors: Map<string, JewelryBoxSlotAnchor>;
  lidPivot: THREE.Group;
  dispose: () => void;
}

function createVelvetTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#2b1c21";
  ctx.fillRect(0, 0, size, size);

  // Micro fiber suede grain for luxury velvet depth
  let seed = 42;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 4500; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const v = rand();
    ctx.fillStyle =
      v > 0.5
        ? `rgba(118, 72, 84, ${0.06 + (v - 0.5) * 0.14})`
        : `rgba(18, 10, 14, ${0.08 + v * 0.16})`;
    ctx.fillRect(x, y, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

function createLidBrandTexture(): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;

  const grad = ctx.createRadialGradient(w / 2, h / 2, 40, w / 2, h / 2, w * 0.55);
  grad.addColorStop(0, "#38242b");
  grad.addColorStop(1, "#1e1418");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Delicate inner border
  ctx.strokeStyle = "rgba(228, 180, 173, 0.36)";
  ctx.lineWidth = 4;
  ctx.strokeRect(42, 42, w - 84, h - 84);

  // Crest diamond
  ctx.save();
  ctx.translate(w / 2, h / 2 - 48);
  ctx.strokeStyle = "#e4b4ad";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, -34);
  ctx.lineTo(24, 0);
  ctx.lineTo(0, 34);
  ctx.lineTo(-24, 0);
  ctx.closePath();
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = "#e4b4ad";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "700 58px -apple-system, BlinkMacSystemFont, sans-serif";
  ctx.fillText("KARATKU", w / 2, h / 2 + 34);

  ctx.fillStyle = "rgba(228, 180, 173, 0.62)";
  ctx.font = "500 22px -apple-system, BlinkMacSystemFont, sans-serif";
  ctx.fillText("PRIVATE GOLD VAULT", w / 2, h / 2 + 86);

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
  const grad = ctx.createRadialGradient(size / 2, size / 2, 16, size / 2, size / 2, size / 2);
  grad.addColorStop(0, "rgba(0, 0, 0, 0.5)");
  grad.addColorStop(0.6, "rgba(0, 0, 0, 0.16)");
  grad.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}

function tagSubtreeWithAssetId(obj: THREE.Object3D, assetId: string) {
  obj.userData.assetId = assetId;
  obj.traverse((child) => {
    child.userData.assetId = assetId;
  });
}

export function buildJewelryBoxScene(params: {
  items: JewelryBoxItemInput[];
  photoDataMap: Record<string, Photo3DData | null>;
}): BuiltJewelryBoxScene {
  const { items, photoDataMap } = params;
  const layout = computeJewelryBoxLayout(items.map((item) => item.spec));

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];
  const childDisposers: Array<() => void> = [];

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

  const lacquerMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#191416"),
      roughness: 0.16,
      metalness: 0.18,
      clearcoat: 0.9,
      clearcoatRoughness: 0.12,
    }),
  );

  const roseTrimMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#e4b4ad"),
      metalness: 0.92,
      roughness: 0.22,
      clearcoat: 0.35,
      clearcoatRoughness: 0.15,
    }),
  );

  const velvetTex = trackTex(createVelvetTexture());
  const velvetMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#3b252c"),
      map: velvetTex,
      roughness: 0.94,
      metalness: 0.02,
      sheen: 0.85,
      sheenColor: new THREE.Color("#7f4d58"),
      sheenRoughness: 0.65,
    }),
  );

  const cushionVelvetMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#482d36"),
      map: velvetTex,
      roughness: 0.92,
      metalness: 0.02,
      sheen: 0.9,
      sheenColor: new THREE.Color("#945b67"),
      sheenRoughness: 0.6,
    }),
  );

  const root = new THREE.Group();
  const { boxWidth, boxDepth, trayWidth, trayDepth } = layout;
  const wallT = (boxWidth - trayWidth) / 2;
  const boxBaseH = 0.62;
  const floorH = 0.26;

  // Box bottom floor
  const floorGeo = trackGeo(new THREE.BoxGeometry(boxWidth, floorH, boxDepth));
  const floorMesh = new THREE.Mesh(floorGeo, lacquerMat);
  floorMesh.position.y = floorH / 2;
  root.add(floorMesh);

  // Exterior walls around tray cavity
  const fbWallGeo = trackGeo(new THREE.BoxGeometry(boxWidth, boxBaseH, wallT));
  const frontWall = new THREE.Mesh(fbWallGeo, lacquerMat);
  frontWall.position.set(0, boxBaseH / 2, (boxDepth - wallT) / 2);
  root.add(frontWall);

  const backWall = new THREE.Mesh(fbWallGeo, lacquerMat);
  backWall.position.set(0, boxBaseH / 2, -(boxDepth - wallT) / 2);
  root.add(backWall);

  const sideWallGeo = trackGeo(new THREE.BoxGeometry(wallT, boxBaseH, trayDepth));
  const leftWall = new THREE.Mesh(sideWallGeo, lacquerMat);
  leftWall.position.set(-(boxWidth - wallT) / 2, boxBaseH / 2, 0);
  root.add(leftWall);

  const rightWall = new THREE.Mesh(sideWallGeo, lacquerMat);
  rightWall.position.set((boxWidth - wallT) / 2, boxBaseH / 2, 0);
  root.add(rightWall);

  // Rose-gold inlay rim along top edge of base box
  const trimH = 0.032;
  const trimW = 0.055;
  const fbTrimGeo = trackGeo(new THREE.BoxGeometry(boxWidth - wallT * 0.6, trimH, trimW));
  const frontTrim = new THREE.Mesh(fbTrimGeo, roseTrimMat);
  frontTrim.position.set(0, boxBaseH + trimH / 2, trayDepth / 2 + trimW / 2 + 0.02);
  root.add(frontTrim);
  const backTrim = new THREE.Mesh(fbTrimGeo, roseTrimMat);
  backTrim.position.set(0, boxBaseH + trimH / 2, -(trayDepth / 2 + trimW / 2 + 0.02));
  root.add(backTrim);

  const sideTrimGeo = trackGeo(new THREE.BoxGeometry(trimW, trimH, trayDepth + 0.08));
  const leftTrim = new THREE.Mesh(sideTrimGeo, roseTrimMat);
  leftTrim.position.set(-(trayWidth / 2 + trimW / 2 + 0.02), boxBaseH + trimH / 2, 0);
  root.add(leftTrim);
  const rightTrim = new THREE.Mesh(sideTrimGeo, roseTrimMat);
  rightTrim.position.set(trayWidth / 2 + trimW / 2 + 0.02, boxBaseH + trimH / 2, 0);
  root.add(rightTrim);

  // Front rose-gold push clasp
  const claspGeo = trackGeo(new THREE.BoxGeometry(0.68, 0.14, 0.065));
  const claspMesh = new THREE.Mesh(claspGeo, roseTrimMat);
  claspMesh.position.set(0, boxBaseH - 0.18, boxDepth / 2 + 0.032);
  root.add(claspMesh);

  // Twin rear hinges
  const hingeGeo = trackGeo(new THREE.CylinderGeometry(0.052, 0.052, 0.44, 16));
  hingeGeo.rotateZ(Math.PI / 2);
  for (const hx of [-boxWidth * 0.28, boxWidth * 0.28]) {
    const hinge = new THREE.Mesh(hingeGeo, roseTrimMat);
    hinge.position.set(hx, boxBaseH, -boxDepth / 2 - 0.01);
    root.add(hinge);
  }

  // Velvet interior floor pad
  const padGeo = trackGeo(new THREE.BoxGeometry(trayWidth, 0.08, trayDepth));
  const padMesh = new THREE.Mesh(padGeo, velvetMat);
  padMesh.position.y = floorH + 0.04;
  root.add(padMesh);
  const trayFloorY = floorH + 0.08;

  // Hinged open lid tilted back (-106° = -1.85 rad from closed)
  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, boxBaseH, -boxDepth / 2);
  const lidHeight = 0.26;
  const lidOuterGeo = trackGeo(new THREE.BoxGeometry(boxWidth, lidHeight, boxDepth));
  const lidOuter = new THREE.Mesh(lidOuterGeo, lacquerMat);
  lidOuter.position.set(0, lidHeight / 2, boxDepth / 2);
  lidPivot.add(lidOuter);

  const lidBrandTex = trackTex(createLidBrandTexture());
  const lidLinerGeo = trackGeo(new THREE.PlaneGeometry(trayWidth, trayDepth));
  const lidLinerMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: lidBrandTex,
      roughness: 0.9,
      metalness: 0.05,
      sheen: 0.65,
      sheenColor: new THREE.Color("#7f4d58"),
    }),
  );
  const lidLiner = new THREE.Mesh(lidLinerGeo, lidLinerMat);
  lidLiner.rotation.x = Math.PI / 2;
  lidLiner.position.set(0, -0.004, boxDepth / 2);
  lidPivot.add(lidLiner);

  lidPivot.rotation.x = -1.85;
  root.add(lidPivot);

  // Subtle compartment divider strips & laid-bare gold items
  const slotAnchors = new Map<string, JewelryBoxSlotAnchor>();
  const dividerH = 0.16;

  for (const slot of layout.slots) {
    const slotGroup = new THREE.Group();
    slotGroup.position.set(slot.x, trayFloorY, slot.z);

    // Subtle compartment rim frame
    const frameW = slot.slotWidth + 0.04;
    const frameD = slot.slotDepth + 0.04;
    const railHGeo = trackGeo(new THREE.BoxGeometry(frameW, dividerH, 0.036));
    const railVGeo = trackGeo(new THREE.BoxGeometry(0.036, dividerH, frameD));

    const rFront = new THREE.Mesh(railHGeo, velvetMat);
    rFront.position.set(0, dividerH / 2, frameD / 2);
    slotGroup.add(rFront);
    const rBack = new THREE.Mesh(railHGeo, velvetMat);
    rBack.position.set(0, dividerH / 2, -frameD / 2);
    slotGroup.add(rBack);
    const rLeft = new THREE.Mesh(railVGeo, velvetMat);
    rLeft.position.set(-frameW / 2, dividerH / 2, 0);
    slotGroup.add(rLeft);
    const rRight = new THREE.Mesh(railVGeo, velvetMat);
    rRight.position.set(frameW / 2, dividerH / 2, 0);
    slotGroup.add(rRight);

    // Compartment interior cushion/roll/well tailored to item type
    let restY = 0.16;
    if (slot.slotType === "ring_roll") {
      const rollGeo = trackGeo(
        new THREE.CylinderGeometry(0.18, 0.18, slot.slotWidth * 0.88, 24),
      );
      rollGeo.rotateZ(Math.PI / 2);
      const roll1 = new THREE.Mesh(rollGeo, cushionVelvetMat);
      roll1.position.set(0, 0.14, -0.2);
      slotGroup.add(roll1);
      const roll2 = new THREE.Mesh(rollGeo, cushionVelvetMat);
      roll2.position.set(0, 0.14, 0.2);
      slotGroup.add(roll2);
      restY = 0.28;
    } else if (slot.slotType === "bar_well") {
      const wellGeo = trackGeo(
        new THREE.BoxGeometry(slot.slotWidth * 0.86, 0.08, slot.slotDepth * 0.86),
      );
      const well = new THREE.Mesh(wellGeo, cushionVelvetMat);
      well.position.y = 0.04;
      slotGroup.add(well);
      restY = 0.19;
    } else {
      const pillowGeo = trackGeo(
        new THREE.BoxGeometry(slot.slotWidth * 0.82, 0.12, slot.slotDepth * 0.82),
      );
      const pillow = new THREE.Mesh(pillowGeo, cushionVelvetMat);
      pillow.position.y = 0.06;
      slotGroup.add(pillow);
      restY = 0.22;
    }

    // Invisible click hitbox matching compartment footprint so tapping small rings/pendants is effortless
    const hitGeo = trackGeo(new THREE.BoxGeometry(slot.slotWidth, 0.65, slot.slotDepth));
    const hitMat = trackMat(
      new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0,
        depthWrite: false,
      }),
    );
    const hitMesh = new THREE.Mesh(hitGeo, hitMat);
    hitMesh.position.y = 0.34;
    hitMesh.userData.assetId = slot.assetId;
    slotGroup.add(hitMesh);

    // Build laid-bare 3D gold item (NEVER wrapped in CertiCard inside the jewelry box)
    const photoData = photoDataMap[slot.assetId];
    const builtItem = photoData
      ? buildPhoto3DAssetGroup(slot.spec, photoData, { showCertiCard: false })
      : buildGold3DAssetGroup(slot.spec, { showCertiCard: false });
    childDisposers.push(builtItem.dispose);

    // Remove item's floating contact shadow plane so box velvet holds natural shadow instead
    builtItem.group.children.forEach((child) => {
      if (child instanceof THREE.Mesh && child.material instanceof THREE.MeshBasicMaterial) {
        child.visible = false;
      }
    });

    const itemPivot = new THREE.Group();
    itemPivot.add(builtItem.group);
    itemPivot.scale.setScalar(slot.fitScale);

    // Pose each piece naturally laid bare inside its velvet compartment
    if (slot.spec.kind === "bar") {
      itemPivot.rotation.x = -Math.PI / 2 + 0.24; // Tilted slightly toward viewer catching softbox sheen
    } else if (slot.spec.kind === "ring") {
      itemPivot.rotation.x = -0.35;
      itemPivot.rotation.y = 0.18;
      restY = 0.38;
    } else {
      itemPivot.rotation.x = -Math.PI / 2 + 0.18;
    }

    itemPivot.position.y = restY;
    tagSubtreeWithAssetId(itemPivot, slot.assetId);
    slotGroup.add(itemPivot);

    // Tag velvet cushion so clicking anywhere on the compartment picks the piece
    tagSubtreeWithAssetId(slotGroup, slot.assetId);
    root.add(slotGroup);

    slotAnchors.set(slot.assetId, {
      group: itemPivot,
      baseY: restY,
      localPos: new THREE.Vector3(slot.x, trayFloorY + restY, slot.z),
    });
  }

  // Soft ambient shadow under the entire jewelry box
  const shadowTex = trackTex(createContactShadowTexture());
  const shadowGeo = trackGeo(new THREE.PlaneGeometry(boxWidth * 1.24, boxDepth * 1.28));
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
  shadowMesh.position.y = -0.02;
  root.add(shadowMesh);

  return {
    group: root,
    layout,
    slotAnchors,
    lidPivot,
    dispose: () => {
      for (const disposeFn of childDisposers) disposeFn();
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
      for (const t of textures) t.dispose();
    },
  };
}
