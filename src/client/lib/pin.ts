const PIN_STORAGE_PREFIX = "karatku:pin-hash:";

export function isValidPin(pin: string): boolean {
  return /^\d{4,6}$/.test(pin);
}

export async function hashPin(pin: string, userId: string): Promise<string> {
  const bytes = new TextEncoder().encode(`karatku:${userId}:${pin}`);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}

export async function verifyPin(
  pin: string,
  userId: string,
  storedHash: string,
): Promise<boolean> {
  if (!isValidPin(pin) || !storedHash) return false;
  return (await hashPin(pin, userId)) === storedHash;
}

export function loadStoredPinHash(userId: string): string | null {
  try {
    return window.localStorage.getItem(`${PIN_STORAGE_PREFIX}${userId}`);
  } catch {
    return null;
  }
}

export function saveStoredPinHash(userId: string, hash: string | null): void {
  try {
    const key = `${PIN_STORAGE_PREFIX}${userId}`;
    if (hash) {
      window.localStorage.setItem(key, hash);
    } else {
      window.localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage quota or privacy-mode errors
  }
}
