import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import * as THREE from "three";
import { buildGold3DSpec, type StudioLightPreset } from "../../shared/gold3d";
import type { FullAsset } from "../lib/api";
import {
  buildJewelryBoxScene,
  type BuiltJewelryBoxScene,
} from "../lib/gold3dBoxScene";
import { loadPhotoAnalysisFromUrl, type Photo3DData } from "../lib/gold3dPhoto";
import { createStudioEnvMap, isWebGLSupported } from "../lib/gold3dScene";
import {
  loadAllPhoto3DPrefs,
  PHOTO3D_PREFS_EVENT,
  serializePhoto3DPrefs,
} from "../lib/photo3dPrefs";
import { Gold3DBoxFallback } from "./Gold3DBoxFallback";

export interface VaultJewelryBoxCanvasProps {
  assets: FullAsset[];
  photoUrlsByAssetId: Record<string, string>;
  selectedAssetId: string | null;
  onSelectAssetId: (assetId: string) => void;
  lightPreset: StudioLightPreset;
  topDown: boolean;
  showLid: boolean;
  zoomed: boolean;
  resetSignal: number;
  onInteract?: () => void;
  ariaLabel: string;
}

export default function VaultJewelryBoxCanvas({
  assets,
  photoUrlsByAssetId,
  selectedAssetId,
  onSelectAssetId,
  lightPreset,
  topDown,
  showLid,
  zoomed,
  resetSignal,
  onInteract,
  ariaLabel,
}: VaultJewelryBoxCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(() => !isWebGLSupported());
  const [photoDataMap, setPhotoDataMap] = useState<Record<string, Photo3DData | null>>({});
  const [prefsVersion, setPrefsVersion] = useState(0);

  useEffect(() => {
    const onPrefsChanged = () => setPrefsVersion((v) => v + 1);
    window.addEventListener(PHOTO3D_PREFS_EVENT, onPrefsChanged);
    return () => window.removeEventListener(PHOTO3D_PREFS_EVENT, onPrefsChanged);
  }, []);

  const items = useMemo(
    () => assets.map((asset) => ({ assetId: asset.id, spec: buildGold3DSpec(asset) })),
    [assets],
  );

  // Load any available product photos asynchronously on-device using saved Focus & Extract prefs
  const allPrefs = useMemo(() => {
    void prefsVersion;
    return loadAllPhoto3DPrefs();
  }, [prefsVersion]);

  const photoKey = useMemo(
    () =>
      items
        .map(
          (item) =>
            `${item.assetId}:${photoUrlsByAssetId[item.assetId] ?? ""}:${serializePhoto3DPrefs(allPrefs[item.assetId])}`,
        )
        .join("|"),
    [items, photoUrlsByAssetId, allPrefs],
  );

  useEffect(() => {
    let cancelled = false;
    const entries = items
      .map((item) => [item.assetId, photoUrlsByAssetId[item.assetId]] as const)
      .filter((entry): entry is readonly [string, string] => Boolean(entry[1]));

    if (entries.length === 0) {
      setPhotoDataMap({});
      return;
    }

    void Promise.all(
      entries.map(async ([assetId, url]) => {
        const data = await loadPhotoAnalysisFromUrl(url, allPrefs[assetId] ?? null);
        return [assetId, data] as const;
      }),
    ).then((results) => {
      if (cancelled) return;
      const nextMap: Record<string, Photo3DData | null> = {};
      for (const [id, data] of results) {
        if (data) nextMap[id] = data;
      }
      setPhotoDataMap(nextMap);
    });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photoKey]);

  const stateRef = useRef({
    rotX: 0.66, // 3/4 luxury jewelry showcase view
    rotY: 0.0,
    targetRotX: 0.66,
    targetRotY: 0.0,
    velX: 0,
    velY: 0,
    dragging: false,
    pointerDownX: 0,
    pointerDownY: 0,
    lastX: 0,
    lastY: 0,
    baseDist: 7.4,
    camZ: 7.4,
    camLookX: 0,
    camLookZ: 0,
    selectedAssetId,
    topDown,
    zoomed,
    showLid,
    reducedMotion: false,
    manualOverride: false,
  });

  const sceneRefs = useRef<{
    renderer: THREE.WebGLRenderer | null;
    scene: THREE.Scene | null;
    camera: THREE.PerspectiveCamera | null;
    pivot: THREE.Group | null;
    envTarget: THREE.WebGLRenderTarget | null;
    builtBox: BuiltJewelryBoxScene | null;
    raycaster: THREE.Raycaster;
    keyLight: THREE.DirectionalLight | null;
    rimLight: THREE.DirectionalLight | null;
  }>({
    renderer: null,
    scene: null,
    camera: null,
    pivot: null,
    envTarget: null,
    builtBox: null,
    raycaster: new THREE.Raycaster(),
    keyLight: null,
    rimLight: null,
  });

  useEffect(() => {
    stateRef.current.selectedAssetId = selectedAssetId;
  }, [selectedAssetId]);

  useEffect(() => {
    stateRef.current.topDown = topDown;
    stateRef.current.manualOverride = false;
    stateRef.current.targetRotX = topDown ? 1.32 : 0.66;
    if (topDown) stateRef.current.targetRotY = 0;
  }, [topDown]);

  useEffect(() => {
    stateRef.current.zoomed = zoomed;
  }, [zoomed]);

  useEffect(() => {
    stateRef.current.showLid = showLid;
  }, [showLid]);

  useEffect(() => {
    if (resetSignal === 0) return;
    stateRef.current.manualOverride = false;
    stateRef.current.targetRotX = topDown ? 1.32 : 0.66;
    stateRef.current.targetRotY = 0;
    stateRef.current.velX = 0;
    stateRef.current.velY = 0;
  }, [resetSignal, topDown]);

  // Initialize Three.js WebGL renderer once
  useEffect(() => {
    const container = containerRef.current;
    if (!container || webglFailed) return;

    const reducedMotion =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    stateRef.current.reducedMotion = reducedMotion;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    const canvas = renderer.domElement;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    canvas.style.display = "block";
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    canvas.style.touchAction = "none";

    const width = Math.max(container.clientWidth, 1);
    const height = Math.max(container.clientHeight, 1);
    renderer.setSize(width, height, false);
    container.appendChild(canvas);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 100);
    camera.position.set(0, 0, stateRef.current.baseDist);

    scene.add(new THREE.AmbientLight("#fff6eb", 0.55));
    const keyLight = new THREE.DirectionalLight("#fff1db", 2.0);
    keyLight.position.set(4.5, 8.5, 5.5);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight("#e4b4ad", 1.35);
    rimLight.position.set(-5.0, 4.0, -4.5);
    scene.add(rimLight);

    const pivot = new THREE.Group();
    scene.add(pivot);

    sceneRefs.current.renderer = renderer;
    sceneRefs.current.scene = scene;
    sceneRefs.current.camera = camera;
    sceneRefs.current.pivot = pivot;
    sceneRefs.current.keyLight = keyLight;
    sceneRefs.current.rimLight = rimLight;

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglFailed(true);
    };
    canvas.addEventListener("webglcontextlost", handleContextLost);

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(entry.contentRect.width, 1);
      const h = Math.max(entry.contentRect.height, 1);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    });
    resizeObserver.observe(container);

    let rafId = 0;
    let prev = performance.now();

    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min((now - prev) / 16.667, 3);
      prev = now;
      const s = stateRef.current;

      if (!s.dragging) {
        if (!s.manualOverride) {
          const lerpF = s.reducedMotion ? 1 : Math.min(1, 0.1 * dt);
          s.rotX += (s.targetRotX - s.rotX) * lerpF;
          s.rotY += (s.targetRotY - s.rotY) * lerpF;
        } else {
          s.rotX += s.velX * dt;
          s.rotY += s.velY * dt;
          const damping = Math.pow(0.92, dt);
          s.velX *= damping;
          s.velY *= damping;
          if (Math.abs(s.velX) < 0.0001) s.velX = 0;
          if (Math.abs(s.velY) < 0.0001) s.velY = 0;
          s.rotX = Math.max(0.18, Math.min(1.38, s.rotX));
        }
      }

      pivot.rotation.x = s.rotX;
      pivot.rotation.y = s.rotY;

      const built = sceneRefs.current.builtBox;
      if (built) {
        // Animate lid smoothly
        const targetLidAngle = s.showLid ? -1.85 : -3.05;
        built.lidPivot.visible = s.showLid || built.lidPivot.rotation.x > -2.9;
        built.lidPivot.rotation.x +=
          (targetLidAngle - built.lidPivot.rotation.x) *
          (s.reducedMotion ? 1 : Math.min(1, 0.14 * dt));

        // Lift selected gold piece gently out of its velvet slot
        let focusX = 0;
        let focusZ = 0;
        built.slotAnchors.forEach((anchor, id) => {
          const isSel = id === s.selectedAssetId;
          const targetY = isSel ? anchor.baseY + 0.18 : anchor.baseY;
          anchor.group.position.y +=
            (targetY - anchor.group.position.y) *
            (s.reducedMotion ? 1 : Math.min(1, 0.18 * dt));
          if (isSel && s.zoomed) {
            focusX = anchor.localPos.x * 0.45;
            focusZ = anchor.localPos.z * 0.45;
          }
        });

        s.camLookX += (focusX - s.camLookX) * (s.reducedMotion ? 1 : Math.min(1, 0.1 * dt));
        s.camLookZ += (focusZ - s.camLookZ) * (s.reducedMotion ? 1 : Math.min(1, 0.1 * dt));
        pivot.position.x = -s.camLookX;
        pivot.position.z = -s.camLookZ;
      }

      const targetZ = s.zoomed ? s.baseDist * 0.62 : s.baseDist;
      s.camZ += (targetZ - s.camZ) * (s.reducedMotion ? 1 : Math.min(1, 0.12 * dt));
      camera.position.z = s.camZ;
      camera.lookAt(0, -0.15, 0);

      renderer.render(scene, camera);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      canvas.removeEventListener("webglcontextlost", handleContextLost);
      if (sceneRefs.current.builtBox) {
        pivot.remove(sceneRefs.current.builtBox.group);
        sceneRefs.current.builtBox.dispose();
        sceneRefs.current.builtBox = null;
      }
      if (sceneRefs.current.envTarget) {
        sceneRefs.current.envTarget.dispose();
        sceneRefs.current.envTarget = null;
      }
      renderer.dispose();
      if (canvas.parentElement === container) {
        container.removeChild(canvas);
      }
      sceneRefs.current.renderer = null;
      sceneRefs.current.scene = null;
      sceneRefs.current.camera = null;
      sceneRefs.current.pivot = null;
    };
  }, [webglFailed]);

  // Studio environment preset updates
  useEffect(() => {
    const { renderer, scene, keyLight, rimLight } = sceneRefs.current;
    if (!renderer || !scene || webglFailed) return;

    if (sceneRefs.current.envTarget) {
      sceneRefs.current.envTarget.dispose();
      sceneRefs.current.envTarget = null;
    }
    const nextEnv = createStudioEnvMap(renderer, lightPreset);
    sceneRefs.current.envTarget = nextEnv;
    scene.environment = nextEnv.texture;

    if (keyLight && rimLight) {
      if (lightPreset === "obsidian") {
        keyLight.color.set("#fff1db");
        keyLight.intensity = 2.0;
        rimLight.color.set("#e4b4ad");
        rimLight.intensity = 1.4;
      } else if (lightPreset === "champagne") {
        keyLight.color.set("#ffebc4");
        keyLight.intensity = 2.3;
        rimLight.color.set("#f3c8ad");
        rimLight.intensity = 1.5;
      } else {
        keyLight.color.set("#ffffff");
        keyLight.intensity = 2.25;
        rimLight.color.set("#dde4ec");
        rimLight.intensity = 1.25;
      }
    }
  }, [lightPreset, webglFailed]);

  // Build/rebuild open velvet box when items or decoded photos change
  useEffect(() => {
    const { pivot, camera } = sceneRefs.current;
    if (!pivot || !camera || webglFailed) return;

    if (sceneRefs.current.builtBox) {
      pivot.remove(sceneRefs.current.builtBox.group);
      sceneRefs.current.builtBox.dispose();
      sceneRefs.current.builtBox = null;
    }

    const builtBox = buildJewelryBoxScene({ items, photoDataMap });
    sceneRefs.current.builtBox = builtBox;
    pivot.add(builtBox.group);

    // Compute comfortable camera distance framing full box width & depth
    const span = Math.max(builtBox.layout.boxWidth * 1.05, builtBox.layout.boxDepth * 1.32);
    const fovRad = (camera.fov * Math.PI) / 180;
    const dist = Math.max(4.8, (span / (2 * Math.tan(fovRad / 2))) * 1.16);
    stateRef.current.baseDist = dist;
    stateRef.current.camZ = stateRef.current.zoomed ? dist * 0.62 : dist;
    camera.position.z = stateRef.current.camZ;
  }, [items, photoDataMap, webglFailed]);

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    event.currentTarget.setPointerCapture?.(event.pointerId);
    stateRef.current.dragging = true;
    stateRef.current.pointerDownX = event.clientX;
    stateRef.current.pointerDownY = event.clientY;
    stateRef.current.lastX = event.clientX;
    stateRef.current.lastY = event.clientY;
    stateRef.current.velX = 0;
    stateRef.current.velY = 0;
    onInteract?.();
  }

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    const s = stateRef.current;
    if (!s.dragging) return;
    const dx = event.clientX - s.lastX;
    const dy = event.clientY - s.lastY;
    s.lastX = event.clientX;
    s.lastY = event.clientY;
    if (Math.hypot(event.clientX - s.pointerDownX, event.clientY - s.pointerDownY) > 4) {
      s.manualOverride = true;
    }
    const nextVy = dx * 0.008;
    const nextVx = dy * 0.007;
    s.rotY += nextVy;
    s.rotX = Math.max(0.18, Math.min(1.38, s.rotX + nextVx));
    s.velY = nextVy;
    s.velX = nextVx;
  }

  function handlePointerUp(event: PointerEvent<HTMLDivElement>) {
    const s = stateRef.current;
    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    s.dragging = false;

    // Distinguish crisp tap/click (< 8px drag) to raycast & select gold piece
    const moved = Math.hypot(
      event.clientX - s.pointerDownX,
      event.clientY - s.pointerDownY,
    );
    if (moved < 8) {
      const container = containerRef.current;
      const { camera, builtBox, raycaster } = sceneRefs.current;
      if (container && camera && builtBox) {
        const rect = container.getBoundingClientRect();
        const ndc = new THREE.Vector2(
          ((event.clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1,
          -((event.clientY - rect.top) / Math.max(rect.height, 1)) * 2 + 1,
        );
        raycaster.setFromCamera(ndc, camera);
        const hits = raycaster.intersectObjects(builtBox.group.children, true);
        for (const hit of hits) {
          const hitId = hit.object.userData?.assetId as string | undefined;
          if (hitId) {
            onSelectAssetId(hitId);
            break;
          }
        }
      }
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const step = 0.2;
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      stateRef.current.manualOverride = true;
      stateRef.current.rotY -= step;
      onInteract?.();
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      stateRef.current.manualOverride = true;
      stateRef.current.rotY += step;
      onInteract?.();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      stateRef.current.manualOverride = true;
      stateRef.current.rotX = Math.max(0.18, stateRef.current.rotX - step);
      onInteract?.();
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      stateRef.current.manualOverride = true;
      stateRef.current.rotX = Math.min(1.38, stateRef.current.rotX + step);
      onInteract?.();
    }
  }

  if (webglFailed) {
    return (
      <Gold3DBoxFallback
        assets={assets}
        photoUrlsByAssetId={photoUrlsByAssetId}
        selectedAssetId={selectedAssetId}
        onSelectAssetId={onSelectAssetId}
      />
    );
  }

  return (
    <div
      ref={containerRef}
      role="img"
      tabIndex={0}
      aria-label={ariaLabel}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={() => {
        stateRef.current.dragging = false;
      }}
      onKeyDown={handleKeyDown}
      className="h-full w-full cursor-grab select-none outline-none active:cursor-grabbing focus-visible:ring-2 focus-visible:ring-[var(--titanium-warm)] focus-visible:ring-inset"
    />
  );
}
