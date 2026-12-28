import { useEffect, useState, type FormEvent } from "react";
import {
  ArrowLeft,
  ChevronLeft,
  Eye,
  EyeOff,
  Lock,
  Mail,
  MailCheck,
  RefreshCw,
} from "lucide-react";
import { formatAuthError } from "../lib/authConfirm";
import { LanguageTogglePill, useI18n } from "../lib/i18n";
import { supabase } from "../lib/supabase";
import { BrandSeal } from "./BrandSeal";
import type { LegalPage } from "./LegalScreen";

type AuthMode = "signin" | "signup" | "magic" | "recovery";

interface PendingVerification {
  kind: "signup" | "magic" | "recovery";
  email: string;
}

interface AuthScreenProps {
  initialError?: string | null;
  onOpenLegal: (page: LegalPage) => void;
  onBack?: () => void;
}

const RESEND_COOLDOWN_SECONDS = 60;

function GoogleMark() {
  return (
    <svg
      className="h-[18px] w-[18px] shrink-0"
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.55-.2-2.27H12v4.3h6.45c-.28 1.48-1.12 2.74-2.38 3.58v2.98h3.85c2.25-2.07 3.57-5.13 3.57-8.59z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.85-2.98c-1.07.72-2.44 1.15-4.08 1.15-3.14 0-5.8-2.12-6.75-4.97H1.27v3.08C3.24 21.3 7.3 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.25 14.29A7.18 7.18 0 0 1 4.88 12c0-.8.14-1.57.37-2.29V6.63H1.27A11.98 11.98 0 0 0 0 12c0 1.94.46 3.77 1.27 5.37l3.98-3.08z"
      />
      <path
        fill="#EA4335"
        d="M12 4.74c1.76 0 3.34.61 4.59 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0 7.3 0 3.24 2.7 1.27 6.63l3.98 3.08c.95-2.85 3.61-4.97 6.75-4.97z"
      />
    </svg>
  );
}

export function AuthScreen({
  initialError,
  onOpenLegal,
  onBack,
}: AuthScreenProps) {
  const { locale, pick } = useI18n();
  const TABS: ReadonlyArray<readonly [Exclude<AuthMode, "recovery">, string]> = [
    ["signin", pick("Masuk", "Sign In")],
    ["signup", pick("Daftar", "Sign Up")],
    ["magic", pick("Tautan", "Link")],
  ];

  const [mode, setMode] = useState<AuthMode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(initialError ?? null);
  const [errorKey, setErrorKey] = useState(0);
  const [unconfirmedEmail, setUnconfirmedEmail] = useState<string | null>(null);
  const [pending, setPending] = useState<PendingVerification | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [resending, setResending] = useState(false);
  const [resendNote, setResendNote] = useState<string | null>(null);

  useEffect(() => {
    if (initialError) {
      setError(initialError);
      setErrorKey((k) => k + 1);
    }
  }, [initialError]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  function triggerError(message: string) {
    setError(message);
    setErrorKey((k) => k + 1);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!supabase) return;
    const cleanEmail = email.trim();
    if (!cleanEmail) return;

    setLoading(true);
    setError(null);
    setUnconfirmedEmail(null);
    setResendNote(null);

    try {
      if (mode === "magic") {
        const { error: otpErr } = await supabase.auth.signInWithOtp({
          email: cleanEmail,
          options: { emailRedirectTo: `${window.location.origin}/auth/confirm` },
        });
        if (otpErr) throw otpErr;
        setPending({ kind: "magic", email: cleanEmail });
        setResendCooldown(RESEND_COOLDOWN_SECONDS);
      } else if (mode === "signup") {
        const { data, error: upErr } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: { emailRedirectTo: `${window.location.origin}/auth/confirm` },
        });
        if (upErr) throw upErr;
        if (!data.session) {
          setPending({ kind: "signup", email: cleanEmail });
          setResendCooldown(RESEND_COOLDOWN_SECONDS);
        }
      } else if (mode === "recovery") {
        const { error: recErr } = await supabase.auth.resetPasswordForEmail(
          cleanEmail,
          { redirectTo: `${window.location.origin}/auth/confirm` },
        );
        if (recErr) throw recErr;
        setPending({ kind: "recovery", email: cleanEmail });
        setResendCooldown(RESEND_COOLDOWN_SECONDS);
      } else {
        const { error: inErr } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });
        if (inErr) {
          if (inErr.message.toLowerCase().includes("email not confirmed")) {
            setUnconfirmedEmail(cleanEmail);
          }
          throw inErr;
        }
      }
    } catch (err) {
      triggerError(
        formatAuthError(
          err instanceof Error
            ? err.message
            : pick("Gagal masuk. Silakan coba lagi.", "Sign-in failed. Please try again."),
          locale,
        ),
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleResend(target: PendingVerification) {
    if (!supabase || resending || resendCooldown > 0) return;
    setResending(true);
    setError(null);
    setResendNote(null);

    try {
      if (target.kind === "signup") {
        const { error: resendErr } = await supabase.auth.resend({
          type: "signup",
          email: target.email,
          options: { emailRedirectTo: `${window.location.origin}/auth/confirm` },
        });
        if (resendErr) throw resendErr;
      } else if (target.kind === "magic") {
        const { error: otpErr } = await supabase.auth.signInWithOtp({
          email: target.email,
          options: { emailRedirectTo: `${window.location.origin}/auth/confirm` },
        });
        if (otpErr) throw otpErr;
      } else {
        const { error: recErr } = await supabase.auth.resetPasswordForEmail(
          target.email,
          { redirectTo: `${window.location.origin}/auth/confirm` },
        );
        if (recErr) throw recErr;
      }

      setResendCooldown(RESEND_COOLDOWN_SECONDS);
      setResendNote(
        pick(
          "Email baru sudah dikirim. Cek kotak masuk atau folder spam.",
          "A new email has been sent. Check your inbox or spam folder.",
        ),
      );
    } catch (err) {
      triggerError(
        formatAuthError(
          err instanceof Error
            ? err.message
            : pick("Gagal mengirim ulang email.", "Failed to resend email."),
          locale,
        ),
      );
    } finally {
      setResending(false);
    }
  }

  async function handleResendUnconfirmed() {
    if (!unconfirmedEmail) return;
    const target: PendingVerification = {
      kind: "signup",
      email: unconfirmedEmail,
    };
    setPending(target);
    setUnconfirmedEmail(null);
    await handleResend(target);
  }

  async function handleGoogle() {
    setError(null);
    setGoogleLoading(true);
    try {
      const response = await fetch("/api/auth/google", {
        method: "POST",
        credentials: "same-origin",
      });
      const data = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        url?: string;
        code?: string;
      };
      if (!response.ok || !data.url) {
        triggerError(
          data.code === "google_not_configured"
            ? pick(
                "Masuk dengan Google sedang dalam konfigurasi. Silakan gunakan email atau tautan masuk untuk sementara.",
                "Google Sign-In is still being configured. Please use email or a sign-in link for now.",
              )
            : pick(
                "Gagal memulai masuk dengan Google. Silakan coba lagi.",
                "Failed to start Google Sign-In. Please try again.",
              ),
        );
        setGoogleLoading(false);
        return;
      }
      window.location.assign(data.url);
    } catch {
      triggerError(
        pick(
          "Gagal menghubungi server. Periksa koneksi Anda lalu coba lagi.",
          "Could not reach the server. Check your connection and try again.",
        ),
      );
      setGoogleLoading(false);
    }
  }

  const activeTabIndex = Math.max(
    0,
    TABS.findIndex(([key]) => key === mode),
  );

  const pendingCopy = pending
    ? pending.kind === "signup"
      ? {
          badge: pick("Verifikasi Email", "Email Verification"),
          title: pick("Cek kotak masuk Anda", "Check your inbox"),
          description: pick(
            "Kami telah mengirim tautan konfirmasi ke alamat email berikut. Klik tautan di dalam email untuk mengaktifkan akun Karatku Anda.",
            "We sent a confirmation link to the email below. Click the link in the email to activate your Karatku account.",
          ),
        }
      : pending.kind === "magic"
        ? {
            badge: pick("Tautan Masuk", "Sign-In Link"),
            title: pick("Tautan masuk terkirim", "Sign-in link sent"),
            description: pick(
              "Buka email Anda dan klik tautan masuk untuk langsung membuka brankas Karatku tanpa password.",
              "Open your email and click the sign-in link to access your Karatku vault passwordlessly.",
            ),
          }
        : {
            badge: pick("Atur Ulang Password", "Reset Password"),
            title: pick("Cek email pemulihan Anda", "Check your recovery email"),
            description: pick(
              "Jika email terdaftar, kami telah mengirim tautan untuk mengatur ulang password akun Karatku Anda.",
              "If this email is registered, we sent a link to reset your Karatku password.",
            ),
          }
    : null;

  return (
    <div className="flex min-h-[100dvh] flex-col justify-between px-5 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] pt-[calc(env(safe-area-inset-top)+1.25rem)]">
      <div className="mx-auto mb-2 flex w-full max-w-sm items-center justify-between">
        {onBack ? (
          <button
            type="button"
            onClick={onBack}
            className="ios-press inline-flex items-center gap-0.5 rounded-xl px-1.5 py-1.5 text-[15px] font-medium text-[var(--accent)]"
          >
            <ChevronLeft className="h-5 w-5 -ml-1" />
            {pick("Brankas Lokal", "Local Vault")}
          </button>
        ) : (
          <div />
        )}
        <LanguageTogglePill />
      </div>

      <div className="animate-view mx-auto flex w-full max-w-sm flex-1 flex-col justify-center">
        <div className="mb-8 flex flex-col items-center text-center">
          <BrandSeal size="lg" />
          <h1 className="mt-4 text-[30px] font-semibold leading-tight tracking-[-0.03em] text-[var(--ink)]">
            Karatku
          </h1>
          <p className="mt-1 text-[14px] text-[var(--ink-muted)]">
            {onBack
              ? pick(
                  "Masuk untuk sinkronisasi & cadangan cloud opsional",
                  "Sign in for optional cloud backup & sync",
                )
              : pick(
                  "Brankas logam mulia & perhiasan privat",
                  "Private gold bar & jewelry vault",
                )}
          </p>
        </div>

        <div className="mineral-group p-5">
          {pending && pendingCopy ? (
            <div key="pending" className="animate-step space-y-4">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--malachite-bg)] text-[var(--malachite)]">
                  <MailCheck className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--accent)]">
                    {pendingCopy.badge}
                  </p>
                  <h2 className="mt-0.5 text-[19px] font-semibold tracking-[-0.02em] text-[var(--ink)]">
                    {pendingCopy.title}
                  </h2>
                </div>
              </div>

              <p className="text-[13px] leading-relaxed text-[var(--ink-muted)]">
                {pendingCopy.description}
              </p>

              <div className="rounded-xl border border-[var(--sep)] bg-[var(--surface-subtle)] px-3.5 py-2.5 text-center">
                <p className="truncate text-[14px] font-medium text-[var(--ink)]">
                  {pending.email}
                </p>
              </div>

              <p className="text-[12px] leading-relaxed text-[var(--ink-tertiary)]">
                {pick(
                  "Belum melihat email? Periksa folder Spam atau Promosi, lalu pastikan alamat email sudah benar.",
                  "Don't see the email? Check your Spam or Promotions folder and verify your email address.",
                )}
              </p>

              {error && (
                <p
                  key={errorKey}
                  className="animate-shake rounded-xl bg-[var(--hematite-bg)] px-3.5 py-2.5 text-[13px] text-[var(--hematite)]"
                >
                  {error}
                </p>
              )}
              {resendNote && (
                <p className="animate-view rounded-xl bg-[var(--malachite-bg)] px-3.5 py-2.5 text-[13px] text-[var(--malachite)]">
                  {resendNote}
                </p>
              )}

              <button
                type="button"
                disabled={resending || resendCooldown > 0}
                onClick={() => void handleResend(pending)}
                className="btn-secondary flex w-full items-center justify-center gap-2 text-[14px]"
              >
                <RefreshCw
                  className={`h-4 w-4 ${resending ? "animate-spin" : ""}`}
                />
                {resending
                  ? pick("Mengirim ulang...", "Resending...")
                  : resendCooldown > 0
                    ? pick(
                        `Kirim ulang dalam ${resendCooldown} dtk`,
                        `Resend in ${resendCooldown}s`,
                      )
                    : pick("Kirim Ulang Email", "Resend Email")}
              </button>

              <button
                type="button"
                onClick={() => {
                  setPending(null);
                  setError(null);
                  setResendNote(null);
                  setMode("signin");
                }}
                className="ios-press flex w-full items-center justify-center gap-1.5 py-1.5 text-[13px] font-medium text-[var(--ink-muted)] transition-colors hover:text-[var(--ink)]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                {pick(
                  "Gunakan email lain atau kembali masuk",
                  "Use another email or go back",
                )}
              </button>
            </div>
          ) : mode === "recovery" ? (
            <form
              key="recovery"
              onSubmit={handleSubmit}
              className="animate-step space-y-3.5"
            >
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--accent)]">
                  {pick("Pemulihan Akun", "Account Recovery")}
                </p>
                <h2 className="mt-0.5 text-[19px] font-semibold tracking-[-0.02em] text-[var(--ink)]">
                  {pick("Lupa password?", "Forgot password?")}
                </h2>
                <p className="mt-1 text-[13px] text-[var(--ink-muted)]">
                  {pick(
                    "Masukkan email akun Anda untuk menerima tautan pengaturan ulang password.",
                    "Enter your account email to receive a password reset link.",
                  )}
                </p>
              </div>

              <div>
                <label
                  htmlFor="auth-email"
                  className="group-label mb-1.5 block px-1"
                >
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

              {error && (
                <p
                  key={errorKey}
                  className="animate-shake rounded-xl bg-[var(--hematite-bg)] px-3.5 py-2.5 text-[13px] text-[var(--hematite)]"
                >
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={loading}
                className="btn-primary w-full text-[15px]"
              >
                {loading
                  ? pick("Mengirim...", "Sending...")
                  : pick("Kirim Tautan Atur Ulang", "Send Reset Link")}
              </button>

              <button
                type="button"
                onClick={() => {
                  setMode("signin");
                  setError(null);
                }}
                className="btn-secondary flex w-full items-center justify-center gap-1.5 text-[14px]"
              >
                <ArrowLeft className="h-4 w-4" />
                {pick("Kembali ke Masuk", "Back to Sign In")}
              </button>
            </form>
          ) : (
            <div key="auth-form" className="animate-view">
              {/* Native iOS sliding UISegmentedControl */}
              <div className="segmented-sliding mb-5 grid-cols-3" role="tablist">
                <div
                  aria-hidden="true"
                  className="segmented-thumb"
                  style={{
                    width: "calc((100% - 6px) / 3)",
                    transform: `translateX(${activeTabIndex * 100}%)`,
                  }}
                />
                {TABS.map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={mode === key}
                    data-active={mode === key}
                    onClick={() => {
                      setMode(key);
                      setError(null);
                      setUnconfirmedEmail(null);
                    }}
                    className="segmented-sliding-item"
                  >
                    {label}
                  </button>
                ))}
              </div>

              <form onSubmit={handleSubmit} className="space-y-3">
                <div>
                  <label
                    htmlFor="auth-email"
                    className="group-label mb-1.5 block px-1"
                  >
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
                    <div className="mb-1.5 flex items-center justify-between px-1">
                      <label htmlFor="auth-password" className="group-label">
                        Password
                      </label>
                      {mode === "signin" && (
                        <button
                          type="button"
                          onClick={() => {
                            setMode("recovery");
                            setError(null);
                            setUnconfirmedEmail(null);
                          }}
                          className="ios-press text-[12px] font-medium text-[var(--accent)] hover:underline"
                        >
                          {pick("Lupa password?", "Forgot password?")}
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]" />
                      <input
                        id="auth-password"
                        type={showPassword ? "text" : "password"}
                        autoComplete={
                          mode === "signup"
                            ? "new-password"
                            : "current-password"
                        }
                        required
                        minLength={6}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={pick("Minimal 6 karakter", "At least 6 characters")}
                        className="mineral-input pl-10 pr-11"
                      />
                      <button
                        type="button"
                        aria-label={
                          showPassword
                            ? pick("Sembunyikan password", "Hide password")
                            : pick("Tampilkan password", "Show password")
                        }
                        onClick={() => setShowPassword((prev) => !prev)}
                        className="ios-press absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-[var(--ink-muted)] hover:text-[var(--ink)]"
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>
                )}

                {error && (
                  <div
                    key={errorKey}
                    className="animate-shake space-y-2 rounded-xl bg-[var(--hematite-bg)] px-3.5 py-2.5 text-[13px] text-[var(--hematite)]"
                  >
                    <p>{error}</p>
                    {unconfirmedEmail && (
                      <button
                        type="button"
                        onClick={() => void handleResendUnconfirmed()}
                        className="font-semibold underline underline-offset-2"
                      >
                        {pick(
                          "Kirim ulang email verifikasi",
                          "Resend verification email",
                        )}
                      </button>
                    )}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading || googleLoading}
                  className="btn-primary mt-1 w-full text-[15px]"
                >
                  {loading
                    ? pick("Memproses...", "Processing...")
                    : mode === "magic"
                      ? pick("Kirim Tautan Masuk", "Send Sign-In Link")
                      : mode === "signup"
                        ? pick("Buat Akun", "Create Account")
                        : pick("Masuk", "Sign In")}
                </button>
              </form>

              <div className="my-4 flex items-center gap-3 text-[11px] font-medium text-[var(--ink-tertiary)]">
                <div className="h-px flex-1 bg-[var(--sep)]" />
                {pick("atau", "or")}
                <div className="h-px flex-1 bg-[var(--sep)]" />
              </div>

              <button
                type="button"
                disabled={loading || googleLoading}
                onClick={handleGoogle}
                className="btn-secondary flex w-full items-center justify-center gap-2.5 text-[15px]"
              >
                <GoogleMark />
                {googleLoading
                  ? pick("Mengarahkan ke Google...", "Redirecting to Google...")
                  : pick("Lanjutkan dengan Google", "Continue with Google")}
              </button>
            </div>
          )}
        </div>
      </div>

      <footer className="mt-8 space-y-1.5 text-center text-[12px] text-[var(--ink-tertiary)]">
        <p>
          {pick(
            "Pencatatan pribadi. Tanpa penyimpanan fisik.",
            "Personal record-keeping. Non-custodial.",
          )}
        </p>
        <div className="flex items-center justify-center gap-2 text-[12px]">
          <button
            type="button"
            onClick={() => onOpenLegal("privacy")}
            className="ios-press hover:text-[var(--ink-muted)] hover:underline"
          >
            {pick("Kebijakan Privasi", "Privacy Policy")}
          </button>
          <span aria-hidden="true">&middot;</span>
          <button
            type="button"
            onClick={() => onOpenLegal("terms")}
            className="ios-press hover:text-[var(--ink-muted)] hover:underline"
          >
            {pick("Syarat & Ketentuan", "Terms of Service")}
          </button>
        </div>
        <p className="font-mono-code text-[11px]">
          Karatku v{__APP_VERSION__}
        </p>
      </footer>
    </div>
  );
}
