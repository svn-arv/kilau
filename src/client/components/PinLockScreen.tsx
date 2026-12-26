import { useState, type FormEvent } from "react";
import { Lock } from "lucide-react";
import { isValidPin, verifyPin } from "../lib/pin";
import { BrandSeal } from "./BrandSeal";

interface PinLockScreenProps {
  userId: string;
  storedHash: string;
  signOutLabel?: string;
  onUnlock: () => void;
  onSignOut: () => Promise<void>;
}

export function PinLockScreen({
  userId,
  storedHash,
  signOutLabel = "Lupa PIN? Keluar akun",
  onUnlock,
  onSignOut,
}: PinLockScreenProps) {
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [errorKey, setErrorKey] = useState(0);
  const [checking, setChecking] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (!isValidPin(pin)) {
      setError("Masukkan PIN 4 sampai 6 digit angka.");
      setErrorKey((k) => k + 1);
      return;
    }
    setChecking(true);
    try {
      const ok = await verifyPin(pin, userId, storedHash);
      if (!ok) {
        setError("PIN tidak cocok.");
        setErrorKey((k) => k + 1);
        setPin("");
        return;
      }
      onUnlock();
    } finally {
      setChecking(false);
    }
  }

  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center px-5">
      <div className="animate-view w-full max-w-xs space-y-6 text-center">
        <div className="flex flex-col items-center">
          <BrandSeal size="lg" />
          <h1 className="mt-4 text-[22px] font-semibold tracking-[-0.02em] text-[var(--ink)]">
            Brankas Terkunci
          </h1>
          <p className="mt-1 text-[13px] text-[var(--ink-muted)]">
            Masukkan PIN lokal untuk membuka Karatku.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mineral-group space-y-3 p-5">
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]" />
            <input
              type="password"
              inputMode="numeric"
              autoFocus
              maxLength={6}
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
              placeholder="PIN 4-6 digit"
              className="mineral-input tnum pl-10 text-center tracking-[0.25em]"
              aria-label="PIN lokal"
            />
          </div>

          {error && (
            <p
              key={errorKey}
              className="animate-shake rounded-xl bg-[var(--hematite-bg)] px-3 py-2 text-[12px] text-[var(--hematite)]"
            >
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={checking || pin.length < 4}
            className="btn-primary w-full text-[15px]"
          >
            {checking ? "Memeriksa..." : "Buka Brankas"}
          </button>
        </form>

        <button
          type="button"
          onClick={() => void onSignOut()}
          className="text-[13px] font-medium text-[var(--accent)]"
        >
          {signOutLabel}
        </button>
      </div>
    </div>
  );
}
