import type { PhotoExtractionOptions } from "./gold3dPhotoMath";

const PREFS_STORAGE_KEY = "karatku:photo3d-prefs:v1";
export const PHOTO3D_PREFS_EVENT = "karatku:photo3d-prefs-changed";

function readAllPrefs(): Record<string, PhotoExtractionOptions> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object"
      ? (parsed as Record<string, PhotoExtractionOptions>)
      : {};
  } catch {
    return {};
  }
}

export function loadPhoto3DPrefs(assetId: string): PhotoExtractionOptions | null {
  const all = readAllPrefs();
  return all[assetId] ?? null;
}

export function loadAllPhoto3DPrefs(): Record<string, PhotoExtractionOptions> {
  return readAllPrefs();
}

export function savePhoto3DPrefs(
  assetId: string,
  prefs: PhotoExtractionOptions,
): void {
  if (typeof window === "undefined") return;
  try {
    const all = readAllPrefs();
    all[assetId] = prefs;
    window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(all));
    window.dispatchEvent(
      new CustomEvent(PHOTO3D_PREFS_EVENT, { detail: { assetId } }),
    );
  } catch {
    // Ignore storage quota / private-mode errors
  }
}

export function clearPhoto3DPrefs(assetId: string): void {
  if (typeof window === "undefined") return;
  try {
    const all = readAllPrefs();
    if (assetId in all) {
      delete all[assetId];
      window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(all));
      window.dispatchEvent(
        new CustomEvent(PHOTO3D_PREFS_EVENT, { detail: { assetId } }),
      );
    }
  } catch {
    // Ignore storage errors
  }
}

export function serializePhoto3DPrefs(
  prefs: PhotoExtractionOptions | null | undefined,
): string {
  if (!prefs) return "default";
  return JSON.stringify({
    f: prefs.focusRect
      ? [
          Number(prefs.focusRect.x.toFixed(3)),
          Number(prefs.focusRect.y.toFixed(3)),
          Number(prefs.focusRect.w.toFixed(3)),
          Number(prefs.focusRect.h.toFixed(3)),
        ]
      : null,
    fg: (prefs.fgSeeds ?? []).map((p) => [
      Number(p.x.toFixed(3)),
      Number(p.y.toFixed(3)),
    ]),
    bg: (prefs.bgSeeds ?? []).map((p) => [
      Number(p.x.toFixed(3)),
      Number(p.y.toFixed(3)),
    ]),
    t: prefs.tolerance ?? 45,
    m: prefs.mode ?? "auto",
    r: prefs.reliefDepth ?? 1,
  });
}
