import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import * as THREE from "three";
import type { Gold3DSpec, StudioLightPreset } from "../../shared/gold3d";
import {
  buildPhoto3DAssetGroup,
  loadPhotoAnalysisFromUrl,
} from "../lib/gold3dPhoto";
import type { PhotoExtractionOptions } from "../lib/gold3dPhotoMath";
import {
  buildGold3DAssetGroup,
  createStudioEnvMap,
  isWebGLSupported,
  type BuiltGold3DAsset,
} from "../lib/gold3dScene";
import { Gold3DFallbackCard } from "./Gold3DFallbackCard";

export interface Gold3DCanvasProps {
  spec: Gold3DSpec;
  showCertiCard: boolean;
  lightPreset: StudioLightPreset;
  zoomed: boolean;
  autoRotate: boolean;
  resetSignal: number;
  photoUrl?: string | null;
  usePhotoModel?: boolean;
  extractionPrefs?: PhotoExtractionOptions | null;
  onPhotoReady?: (mode: "cutout" | "framed" | "fallback") => void;
  onInteract?: () => void;
  className?: string;
  ariaLabel: string;
}

export default function Gold3DCanvas({
  spec,
  showCertiCard,
  lightPreset,
  zoomed,
  autoRotate,
  resetSignal,
  photoUrl = null,
  usePhotoModel = true,
  extractionPrefs = null,
  onPhotoReady,
  onInteract,
  className = "",
  ariaLabel,
}: Gold3DCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(() => !isWebGLSupported());

  const stateRef = useRef({
    rotX: spec.kind === "bar" ? 0.08 : 0.14,
    rotY: spec.kind === "bar" ? -0.32 : -0.38,
    velX: 0,
    velY: 0,
    dragging: false,
    lastX: 0,
    lastY: 0,
    entryScale: 0.84,
    baseDistance: 4.25,
    cameraZ: 4.25,
    zoomed,
    autoRotate,
    lastInteractionMs: 0,
    reducedMotion: false,
  });

  const sceneRefs = useRef<{
    renderer: THREE.WebGLRenderer | null;
    scene: THREE.Scene | null;
    camera: THREE.PerspectiveCamera | null;
    pivot: THREE.Group | null;
    envTarget: THREE.WebGLRenderTarget | null;
    built: BuiltGold3DAsset | null;
    keyLight: THREE.DirectionalLight | null;
    rimLight: THREE.DirectionalLight | null;
  }>({
    renderer: null,
    scene: null,
    camera: null,
    pivot: null,
    envTarget: null,
    built: null,
    keyLight: null,
    rimLight: null,
  });

  useEffect(() => {
    stateRef.current.zoomed = zoomed;
  }, [zoomed]);

  useEffect(() => {
    stateRef.current.autoRotate = autoRotate;
  }, [autoRotate]);

  useEffect(() => {
    if (resetSignal === 0) return;
    stateRef.current.rotX = spec.kind === "bar" ? 0.08 : 0.14;
    stateRef.current.rotY = spec.kind === "bar" ? -0.32 : -0.38;
    stateRef.current.velX = 0;
    stateRef.current.velY = 0;
    stateRef.current.lastInteractionMs = 0;
  }, [resetSignal, spec.kind]);

  // Mount Three.js renderer once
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
    renderer.toneMappingExposure = 1.16;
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
    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 100);
    camera.position.set(0, 0.05, stateRef.current.baseDistance);

    const ambient = new THREE.AmbientLight("#fff8ed", 0.45);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight("#fff3df", 1.85);
    keyLight.position.set(3.4, 4.5, 5.2);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight("#e4b4ad", 1.35);
    rimLight.position.set(-4.2, 2.2, -3.5);
    scene.add(rimLight);

    const fillLight = new THREE.DirectionalLight("#e8ecf0", 0.65);
    fillLight.position.set(-3.5, -1.5, 4.0);
    scene.add(fillLight);

    const pivot = new THREE.Group();
    scene.add(pivot);

    sceneRefs.current.renderer = renderer;
    sceneRefs.current.scene = scene;
    sceneRefs.current.camera = camera;
    sceneRefs.current.pivot = pivot;
    sceneRefs.current.keyLight = keyLight;
    sceneRefs.current.rimLight = rimLight;

    const handleContextLost = (event: Event) => {
      event.preventDefault();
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
    let prevTime = performance.now();

    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min((now - prevTime) / 16.667, 3);
      prevTime = now;

      const s = stateRef.current;

      if (!s.dragging) {
        s.rotX += s.velX * dt;
        s.rotY += s.velY * dt;
        const damping = Math.pow(0.93, dt);
        s.velX *= damping;
        s.velY *= damping;

        if (Math.abs(s.velX) < 0.0001) s.velX = 0;
        if (Math.abs(s.velY) < 0.0001) s.velY = 0;

        // Clamp vertical tilt smoothly
        if (s.rotX > 1.05) {
          s.rotX = 1.05;
          s.velX = 0;
        } else if (s.rotX < -1.05) {
          s.rotX = -1.05;
          s.velX = 0;
        }

        const idleElapsed = now - s.lastInteractionMs;
        if (s.autoRotate && !s.reducedMotion && idleElapsed > 1800) {
          s.rotY += 0.0046 * dt;
        }
      }

      if (pivot) {
        pivot.rotation.x = s.rotX;
        pivot.rotation.y = s.rotY;
        const floatY = s.reducedMotion ? 0 : Math.sin(now * 0.0014) * 0.035;
        pivot.position.y = floatY;

        if (s.reducedMotion) {
          s.entryScale = 1;
        } else {
          s.entryScale += (1 - s.entryScale) * Math.min(1, 0.16 * dt);
        }
        pivot.scale.setScalar(s.entryScale);
      }

      const targetZ = s.zoomed ? s.baseDistance * 0.72 : s.baseDistance;
      if (s.reducedMotion) {
        s.cameraZ = targetZ;
      } else {
        s.cameraZ += (targetZ - s.cameraZ) * Math.min(1, 0.14 * dt);
      }
      camera.position.z = s.cameraZ;

      renderer.render(scene, camera);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      canvas.removeEventListener("webglcontextlost", handleContextLost);
      if (sceneRefs.current.built) {
        pivot.remove(sceneRefs.current.built.group);
        sceneRefs.current.built.dispose();
        sceneRefs.current.built = null;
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

  // Update studio environment preset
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
        keyLight.color.set("#fff3df");
        keyLight.intensity = 1.85;
        rimLight.color.set("#e4b4ad");
        rimLight.intensity = 1.4;
      } else if (lightPreset === "champagne") {
        keyLight.color.set("#ffecc9");
        keyLight.intensity = 2.15;
        rimLight.color.set("#f2c8b0");
        rimLight.intensity = 1.5;
      } else {
        keyLight.color.set("#ffffff");
        keyLight.intensity = 2.1;
        rimLight.color.set("#dde4ec");
        rimLight.intensity = 1.25;
      }
    }
  }, [lightPreset, webglFailed]);

  // Build or swap the 3D asset mesh (photo-reconstructed if photoUrl & enabled, else procedural default)
  useEffect(() => {
    const { pivot, camera } = sceneRefs.current;
    if (!pivot || !camera || webglFailed) return;

    let cancelled = false;

    const mountBuilt = (built: BuiltGold3DAsset) => {
      if (cancelled) {
        built.dispose();
        return;
      }
      if (sceneRefs.current.built) {
        pivot.remove(sceneRefs.current.built.group);
        sceneRefs.current.built.dispose();
        sceneRefs.current.built = null;
      }
      sceneRefs.current.built = built;
      pivot.add(built.group);

      stateRef.current.baseDistance = built.baseDistance;
      stateRef.current.entryScale = stateRef.current.reducedMotion ? 1 : 0.84;
      stateRef.current.rotX = spec.kind === "bar" ? 0.08 : 0.14;
      stateRef.current.rotY = spec.kind === "bar" ? -0.32 : -0.38;
      stateRef.current.velX = 0;
      stateRef.current.velY = 0;
      camera.position.z = stateRef.current.zoomed
        ? built.baseDistance * 0.72
        : built.baseDistance;
    };

    // Always mount procedural default immediately so there is never an empty flash
    mountBuilt(buildGold3DAssetGroup(spec, { showCertiCard }));

    if (photoUrl && usePhotoModel) {
      void loadPhotoAnalysisFromUrl(photoUrl, extractionPrefs).then((photoData) => {
        if (cancelled) return;
        if (!photoData) {
          onPhotoReady?.("fallback");
          return;
        }
        const photoBuilt = buildPhoto3DAssetGroup(spec, photoData, {
          showCertiCard,
        });
        mountBuilt(photoBuilt);
        onPhotoReady?.(photoData.mode);
      });
    } else {
      onPhotoReady?.("fallback");
    }

    return () => {
      cancelled = true;
    };
  }, [
    spec,
    showCertiCard,
    photoUrl,
    usePhotoModel,
    extractionPrefs,
    onPhotoReady,
    webglFailed,
  ]);

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    event.currentTarget.setPointerCapture?.(event.pointerId);
    stateRef.current.dragging = true;
    stateRef.current.lastX = event.clientX;
    stateRef.current.lastY = event.clientY;
    stateRef.current.velX = 0;
    stateRef.current.velY = 0;
    stateRef.current.lastInteractionMs = performance.now();
    onInteract?.();
  }

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    const s = stateRef.current;
    if (!s.dragging) return;
    const dx = event.clientX - s.lastX;
    const dy = event.clientY - s.lastY;
    s.lastX = event.clientX;
    s.lastY = event.clientY;
    const nextVy = dx * 0.011;
    const nextVx = dy * 0.009;
    s.rotY += nextVy;
    s.rotX = Math.max(-1.05, Math.min(1.05, s.rotX + nextVx));
    s.velY = nextVy;
    s.velX = nextVx;
    s.lastInteractionMs = performance.now();
  }

  function handlePointerUp(event: PointerEvent<HTMLDivElement>) {
    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    stateRef.current.dragging = false;
    stateRef.current.lastInteractionMs = performance.now();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const step = 0.24;
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      stateRef.current.rotY -= step;
      stateRef.current.lastInteractionMs = performance.now();
      onInteract?.();
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      stateRef.current.rotY += step;
      stateRef.current.lastInteractionMs = performance.now();
      onInteract?.();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      stateRef.current.rotX = Math.max(-1.05, stateRef.current.rotX - step);
      stateRef.current.lastInteractionMs = performance.now();
      onInteract?.();
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      stateRef.current.rotX = Math.min(1.05, stateRef.current.rotX + step);
      stateRef.current.lastInteractionMs = performance.now();
      onInteract?.();
    }
  }

  if (webglFailed) {
    return (
      <Gold3DFallbackCard
        spec={spec}
        showCertiCard={showCertiCard}
        lightPreset={lightPreset}
        photoUrl={photoUrl}
        usePhotoModel={usePhotoModel}
        ariaLabel={ariaLabel}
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
      onPointerCancel={handlePointerUp}
      onKeyDown={handleKeyDown}
      className={`h-full w-full cursor-grab select-none outline-none active:cursor-grabbing focus-visible:ring-2 focus-visible:ring-[var(--titanium-warm)] focus-visible:ring-inset ${className}`}
    />
  );
}
