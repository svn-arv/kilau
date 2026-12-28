import { useState, type FormEvent } from "react";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  ShieldCheck,
} from "lucide-react";
import {
  formatAuthError,
  getAuthConfirmCopy,
  type AuthConfirmRoute,
} from "../lib/authConfirm";
import { useI18n } from "../lib/i18n";
import { supabase } from "../lib/supabase";
import { BrandSeal } from "./BrandSeal";

interface AuthConfirmScreenProps {
  route: Extract<AuthConfirmRoute, { active: true }>;
  onComplete: () => void;
  onCancel: () => void;
}

export function AuthConfirmScreen({
  route,
  onComplete,
  onCancel,
}: AuthConfirmScreenProps) {
  const { locale, pick } = useI18n();
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState<string | null>(
    route.status === "error" ? route.message : null,
  );
  const [errorKey, setErrorKey] = useState(0);
  const [verified, setVerified] = useState(false);
  const [showPasswordReset, setShowPasswordReset] = useState(false);

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordSaved, setPasswordSaved] = useState(false);

  const copy =
    route.status === "ready"
      ? getAuthConfirmCopy(route.params.type, locale)
      : null;

  async function handleConfirm() {
    if (!supabase || route.status !== "ready") return;
    setVerifying(true);
    setError(null);

    try {
      const { error: verifyErr } = await supabase.auth.verifyOtp({
        token_hash: route.params.tokenHash,
        type: route.params.type,
      });
      if (verifyErr) throw verifyErr;

      setVerified(true);
      if (route.params.type === "recovery") {
        setShowPasswordReset(true);
      } else {
        onComplete();
      }
    } catch (err) {
      setError(
        formatAuthError(
          err instanceof Error
            ? err.message
            : pick("Gagal memverifikasi tautan.", "Failed to verify link."),
          locale,
        ),
      );
      setErrorKey((k) => k + 1);
    } finally {
      setVerifying(false);
    }
  }

  async function handleUpdatePassword(event: FormEvent) {
    event.preventDefault();
    if (!supabase) return;
    setError(null);

    if (newPassword.length < 6) {
      setError(
        pick(
          "Password minimal harus 6 karakter.",
          "Password must be at least 6 characters.",
        ),
      );
      setErrorKey((k) => k + 1);
      return;
    }
    if (newPassword !== confirmPassword) {
      setError(
        pick(
          "Konfirmasi password tidak sama.",
          "Password confirmation does not match.",
        ),
      );
      setErrorKey((k) => k + 1);
      return;
    }

    setSavingPassword(true);
    try {
      const { error: updateErr } = await supabase.auth.updateUser({
        password: newPassword,
      });
      if (updateErr) throw updateErr;
      setPasswordSaved(true);
    } catch (err) {
      setError(
        formatAuthError(
          err instanceof Error
            ? err.message
            : pick("Gagal memperbarui password.", "Failed to update password."),
          locale,
        ),
      );
      setErrorKey((k) => k + 1);
    } finally {
      setSavingPassword(false);
    }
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
            {pick(
              "Brankas logam mulia & perhiasan privat",
              "Private gold bar & jewelry vault",
            )}
          </p>
        </div>

        <div className="mineral-group p-5">
          {passwordSaved ? (
            <div key="saved" className="animate-step space-y-4 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--malachite-bg)] text-[var(--malachite)]">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <div>
                <h2 className="text-[18px] font-semibold tracking-[-0.02em] text-[var(--ink)]">
                  {pick("Password diperbarui", "Password updated")}
                </h2>
                <p className="mt-1 text-[13px] leading-relaxed text-[var(--ink-muted)]">
                  {pick(
                    "Password baru Anda sudah aktif. Anda dapat langsung membuka brankas Karatku.",
                    "Your new password is active. You can now open your Karatku vault.",
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={onComplete}
                className="btn-primary w-full text-[15px]"
              >
                {pick("Buka Brankas", "Open Vault")}
              </button>
            </div>
          ) : showPasswordReset ? (
            <form
              key="reset"
              onSubmit={handleUpdatePassword}
              className="animate-step space-y-3.5"
            >
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--accent)]">
                  {pick("Keamanan Akun", "Account Security")}
                </p>
                <h2 className="mt-1 text-[19px] font-semibold tracking-[-0.02em] text-[var(--ink)]">
                  {pick("Buat password baru", "Create a new password")}
                </h2>
                <p className="mt-1 text-[13px] text-[var(--ink-muted)]">
                  {pick(
                    "Masukkan password baru untuk akun Karatku Anda.",
                    "Enter a new password for your Karatku account.",
                  )}
                </p>
              </div>

              <div>
                <label
                  htmlFor="new-password"
                  className="group-label mb-1.5 block px-1"
                >
                  {pick("Password Baru", "New Password")}
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]" />
                  <input
                    id="new-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    required
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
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

              <div>
                <label
                  htmlFor="confirm-password"
                  className="group-label mb-1.5 block px-1"
                >
                  {pick("Ulangi Password Baru", "Confirm New Password")}
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]" />
                  <input
                    id="confirm-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder={pick("Ketik ulang password", "Re-enter password")}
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
                disabled={savingPassword}
                className="btn-primary w-full text-[15px]"
              >
                {savingPassword
                  ? pick("Menyimpan...", "Saving...")
                  : pick("Simpan Password Baru", "Save New Password")}
              </button>
            </form>
          ) : route.status === "error" || (error && !verifying && !verified) ? (
            <div key="err" className="animate-step space-y-4 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--hematite-bg)] text-[var(--hematite)]">
                <AlertCircle className="h-6 w-6" />
              </div>
              <div>
                <h2 className="text-[18px] font-semibold tracking-[-0.02em] text-[var(--ink)]">
                  {pick("Tautan tidak dapat digunakan", "Link cannot be used")}
                </h2>
                <p className="mt-1 text-[13px] leading-relaxed text-[var(--ink-muted)]">
                  {error}
                </p>
              </div>
              <button
                type="button"
                onClick={onCancel}
                className="btn-primary w-full text-[15px]"
              >
                {pick("Kembali ke Halaman Masuk", "Back to Sign In")}
              </button>
            </div>
          ) : verified && copy ? (
            <div key="ok" className="animate-step space-y-4 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--malachite-bg)] text-[var(--malachite)]">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <div>
                <h2 className="text-[18px] font-semibold tracking-[-0.02em] text-[var(--ink)]">
                  {copy.successTitle}
                </h2>
                <p className="mt-1 text-[13px] leading-relaxed text-[var(--ink-muted)]">
                  {copy.successDescription}
                </p>
              </div>
            </div>
          ) : copy ? (
            <div key="confirm" className="animate-step space-y-4">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--accent)]">
                    {copy.badge}
                  </p>
                  <h2 className="mt-0.5 text-[19px] font-semibold tracking-[-0.02em] text-[var(--ink)]">
                    {copy.title}
                  </h2>
                </div>
              </div>

              <p className="text-[13px] leading-relaxed text-[var(--ink-muted)]">
                {copy.description}
              </p>

              <button
                type="button"
                disabled={verifying}
                onClick={() => void handleConfirm()}
                className="btn-primary w-full text-[15px]"
              >
                {verifying ? copy.processingLabel : copy.buttonLabel}
              </button>

              <button
                type="button"
                onClick={onCancel}
                className="btn-secondary flex w-full items-center justify-center gap-1.5 text-[14px]"
              >
                <ArrowLeft className="h-4 w-4" />
                {pick("Kembali ke Halaman Masuk", "Back to Sign In")}
              </button>
            </div>
          ) : null}
        </div>
      </div>

      <footer className="mt-8 text-center text-[12px] text-[var(--ink-tertiary)]">
        <p>
          {pick(
            "Pencatatan pribadi. Tanpa penyimpanan fisik.",
            "Personal record-keeping. Non-custodial.",
          )}
        </p>
        <p className="font-mono-code mt-1 text-[11px]">
          Karatku v{__APP_VERSION__}
        </p>
      </footer>
    </div>
  );
}
