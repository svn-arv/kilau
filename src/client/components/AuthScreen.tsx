import { useState, type FormEvent } from "react";
import { Lock, Mail } from "lucide-react";
import { supabase } from "../lib/supabase";
import { BrandSeal } from "./BrandSeal";

type AuthMode = "signin" | "signup" | "magic";

export function AuthScreen() {
  const [mode, setMode] = useState<AuthMode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!supabase) return;
    setLoading(true);
    setError(null);
    setMessage(null);

    try {
      if (mode === "magic") {
        const { error: otpErr } = await supabase.auth.signInWithOtp({
          email,
          options: { emailRedirectTo: window.location.origin },
        });
        if (otpErr) throw otpErr;
        setMessage("Tautan masuk sudah dikirim ke email Anda.");
      } else if (mode === "signup") {
        const { error: upErr } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin },
        });
        if (upErr) throw upErr;
        setMessage("Akun dibuat. Cek email Anda bila diminta konfirmasi.");
      } else {
        const { error: inErr } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (inErr) throw inErr;
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal masuk. Silakan coba lagi.",
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogle() {
    if (!supabase) return;
    setError(null);
    const { error: oauthErr } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: window.location.origin },
    });
    if (oauthErr) setError(oauthErr.message);
  }

  return (
    <div className="flex min-h-[100dvh] flex-col justify-between px-5 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] pt-[calc(env(safe-area-inset-top)+2rem)]">
      <div className="animate-view mx-auto flex w-full max-w-sm flex-1 flex-col justify-center">
        <div className="mb-8 flex flex-col items-center text-center">
          <BrandSeal size="lg" />
          <h1 className="mt-4 text-[30px] font-semibold leading-tight tracking-[-0.03em] text-[var(--ink)]">
            Karatku
          </h1>
          <p className="mt-1 text-[14px] text-[var(--ink-muted)]">
            Brankas logam mulia &amp; perhiasan privat
          </p>
        </div>

        <div className="mineral-group p-5">
          <div className="segmented-track mb-5 grid-cols-3">
            {(
              [
                ["signin", "Masuk"],
                ["signup", "Daftar"],
                ["magic", "Tautan"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                data-active={mode === key}
                onClick={() => {
                  setMode(key);
                  setError(null);
                  setMessage(null);
                }}
                className="segmented-item"
              >
                {label}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="space-y-3">
            <div>
              <label htmlFor="auth-email" className="group-label mb-1.5 block px-1">
                Email
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]" />
                <input
                  id="auth-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama@email.com"
                  className="mineral-input pl-10"
                />
              </div>
            </div>

            {mode !== "magic" && (
              <div>
                <label htmlFor="auth-password" className="group-label mb-1.5 block px-1">
                  Password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]" />
                  <input
                    id="auth-password"
                    type="password"
                    autoComplete={mode === "signup" ? "new-password" : "current-password"}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimal 6 karakter"
                    className="mineral-input pl-10"
                  />
                </div>
              </div>
            )}

            {error && (
              <p className="rounded-xl bg-[var(--hematite-bg)] px-3.5 py-2.5 text-[13px] text-[var(--hematite)]">
                {error}
              </p>
            )}
            {message && (
              <p className="rounded-xl bg-[var(--malachite-bg)] px-3.5 py-2.5 text-[13px] text-[var(--malachite)]">
                {message}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="btn-primary mt-1 w-full text-[15px]"
            >
              {loading
                ? "Memproses..."
                : mode === "magic"
                  ? "Kirim Tautan Masuk"
                  : mode === "signup"
                    ? "Buat Akun"
                    : "Masuk"}
            </button>
          </form>

          <div className="my-4 flex items-center gap-3 text-[11px] font-medium text-[var(--ink-tertiary)]">
            <div className="h-px flex-1 bg-[var(--sep)]" />
            atau
            <div className="h-px flex-1 bg-[var(--sep)]" />
          </div>

          <button
            type="button"
            onClick={handleGoogle}
            className="btn-secondary w-full text-[15px]"
          >
            Lanjutkan dengan Google
          </button>
        </div>
      </div>

      <footer className="mt-8 text-center text-[12px] text-[var(--ink-tertiary)]">
        <p>Pencatatan pribadi. Tanpa penyimpanan fisik.</p>
        <p className="font-mono-code mt-1 text-[11px]">
          Karatku v{__APP_VERSION__}
        </p>
      </footer>
    </div>
  );
}
