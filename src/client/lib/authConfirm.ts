import type { EmailOtpType } from "@supabase/supabase-js";
import type { Locale } from "../../shared/i18n";

export const VALID_AUTH_CONFIRM_TYPES = [
  "signup",
  "magiclink",
  "recovery",
  "email_change",
  "invite",
  "email",
] as const satisfies readonly EmailOtpType[];

export type AuthConfirmType = (typeof VALID_AUTH_CONFIRM_TYPES)[number];

export interface AuthConfirmParams {
  tokenHash: string;
  type: AuthConfirmType;
}

export type AuthConfirmRoute =
  | { active: false }
  | { active: true; status: "ready"; params: AuthConfirmParams }
  | { active: true; status: "error"; message: string };

export interface AuthConfirmCopy {
  badge: string;
  title: string;
  description: string;
  buttonLabel: string;
  processingLabel: string;
  successTitle: string;
  successDescription: string;
}

export function isAuthConfirmType(value: string | null): value is AuthConfirmType {
  if (!value) return false;
  return (VALID_AUTH_CONFIRM_TYPES as readonly string[]).includes(value);
}

export function parseAuthConfirmLocation(
  pathname: string,
  search: string,
  hash = "",
  locale: Locale = "id",
): AuthConfirmRoute {
  const normalizedPath = pathname.replace(/\/+$/, "") || "/";
  if (normalizedPath !== "/auth/confirm") {
    return { active: false };
  }

  const query = new URLSearchParams(search);
  const hashParams = new URLSearchParams(hash.startsWith("#") ? hash.slice(1) : hash);

  const errorDesc =
    query.get("error_description") ||
    hashParams.get("error_description") ||
    query.get("error") ||
    hashParams.get("error");
  if (errorDesc) {
    return {
      active: true,
      status: "error",
      message: formatAuthError(errorDesc, locale),
    };
  }

  const tokenHash = query.get("token_hash")?.trim() ?? "";
  const rawType = query.get("type")?.trim() ?? "";

  if (!tokenHash || !isAuthConfirmType(rawType)) {
    return {
      active: true,
      status: "error",
      message:
        locale === "en"
          ? "The verification link is incomplete or invalid. Request a new link from the sign-in screen."
          : "Tautan verifikasi tidak lengkap atau tidak valid. Minta tautan baru dari halaman masuk.",
    };
  }

  return {
    active: true,
    status: "ready",
    params: {
      tokenHash,
      type: rawType,
    },
  };
}

export function getAuthConfirmCopy(
  type: AuthConfirmType,
  locale: Locale = "id",
): AuthConfirmCopy {
  const isEn = locale === "en";
  switch (type) {
    case "signup":
    case "email":
      return isEn
        ? {
            badge: "Account Verification",
            title: "Confirm your email",
            description:
              "Click the button below to verify your email address and unlock your Karatku vault.",
            buttonLabel: "Confirm Email & Sign In",
            processingLabel: "Verifying email...",
            successTitle: "Email verified",
            successDescription: "Your Karatku vault is ready to use.",
          }
        : {
            badge: "Verifikasi Akun",
            title: "Konfirmasi email Anda",
            description:
              "Klik tombol di bawah untuk menyelesaikan verifikasi alamat email dan membuka brankas Karatku Anda.",
            buttonLabel: "Konfirmasi Email & Masuk",
            processingLabel: "Memverifikasi email...",
            successTitle: "Email terverifikasi",
            successDescription: "Brankas Karatku Anda siap digunakan.",
          };
    case "magiclink":
      return isEn
        ? {
            badge: "Sign-In Link",
            title: "Sign in to Karatku",
            description:
              "Click the button below to securely continue signing in to your Karatku account.",
            buttonLabel: "Sign In to Vault",
            processingLabel: "Verifying link...",
            successTitle: "Signed in",
            successDescription: "Redirecting to your Karatku vault...",
          }
        : {
            badge: "Tautan Masuk",
            title: "Masuk ke Karatku",
            description:
              "Klik tombol di bawah untuk melanjutkan masuk ke akun Karatku Anda secara aman.",
            buttonLabel: "Masuk ke Brankas",
            processingLabel: "Memverifikasi tautan...",
            successTitle: "Berhasil masuk",
            successDescription: "Mengalihkan ke brankas Karatku Anda...",
          };
    case "recovery":
      return isEn
        ? {
            badge: "Account Security",
            title: "Reset your password",
            description:
              "Click the button below to verify your recovery link and set a new password.",
            buttonLabel: "Continue to Reset Password",
            processingLabel: "Verifying link...",
            successTitle: "Link verified",
            successDescription: "Create a new password for your Karatku account.",
          }
        : {
            badge: "Keamanan Akun",
            title: "Atur ulang password",
            description:
              "Klik tombol di bawah untuk memverifikasi tautan pemulihan dan membuat password baru.",
            buttonLabel: "Lanjutkan Atur Password",
            processingLabel: "Memverifikasi tautan...",
            successTitle: "Tautan terverifikasi",
            successDescription: "Buat password baru untuk akun Karatku Anda.",
          };
    case "email_change":
      return isEn
        ? {
            badge: "Email Change",
            title: "Confirm your new email",
            description:
              "Click the button below to confirm the new email address for your Karatku account.",
            buttonLabel: "Confirm Email Change",
            processingLabel: "Confirming change...",
            successTitle: "Email updated",
            successDescription: "Your Karatku account email has been confirmed.",
          }
        : {
            badge: "Perubahan Email",
            title: "Konfirmasi email baru",
            description:
              "Klik tombol di bawah untuk mengonfirmasi perubahan alamat email akun Karatku Anda.",
            buttonLabel: "Konfirmasi Perubahan Email",
            processingLabel: "Mengonfirmasi perubahan...",
            successTitle: "Email diperbarui",
            successDescription: "Alamat email akun Karatku Anda telah dikonfirmasi.",
          };
    case "invite":
      return isEn
        ? {
            badge: "Invitation",
            title: "Accept Karatku invite",
            description:
              "Click the button below to accept the invitation and activate your Karatku account.",
            buttonLabel: "Accept Invite & Sign In",
            processingLabel: "Activating account...",
            successTitle: "Invite accepted",
            successDescription: "Your Karatku account is now active.",
          }
        : {
            badge: "Undangan",
            title: "Terima undangan Karatku",
            description:
              "Klik tombol di bawah untuk menerima undangan dan mengaktifkan akun Karatku Anda.",
            buttonLabel: "Terima Undangan & Masuk",
            processingLabel: "Mengaktifkan akun...",
            successTitle: "Undangan diterima",
            successDescription: "Akun Karatku Anda telah aktif.",
          };
  }
}

export function formatAuthError(
  rawMessage: string,
  locale: Locale = "id",
): string {
  const isEn = locale === "en";
  const msg = rawMessage.trim();
  const lower = msg.toLowerCase();

  if (
    lower.includes("expired") ||
    lower.includes("otp_expired") ||
    lower.includes("invalid or has expired") ||
    lower.includes("token has expired")
  ) {
    return isEn
      ? "This link has expired or was already used. Please request a new link."
      : "Tautan sudah kedaluwarsa atau pernah digunakan. Silakan minta tautan baru.";
  }
  if (lower.includes("invalid login credentials")) {
    return isEn
      ? "Incorrect email or password."
      : "Email atau password tidak sesuai.";
  }
  if (lower.includes("email not confirmed")) {
    return isEn
      ? "Your email has not been confirmed yet. Check your inbox or resend the verification email."
      : "Email Anda belum dikonfirmasi. Cek kotak masuk atau kirim ulang email verifikasi.";
  }
  if (lower.includes("user already registered")) {
    return isEn
      ? "This email is already registered. Please sign in or use Forgot Password."
      : "Email ini sudah terdaftar. Silakan masuk atau gunakan Lupa Password.";
  }
  if (lower.includes("rate limit") || lower.includes("security purposes")) {
    return isEn
      ? "Too many requests. Please wait a moment and try again."
      : "Terlalu banyak permintaan. Tunggu sebentar lalu coba lagi.";
  }
  if (lower.includes("password should be at least")) {
    return isEn
      ? "Password must be at least 6 characters."
      : "Password minimal harus 6 karakter.";
  }

  return (
    msg ||
    (isEn
      ? "An authentication error occurred. Please try again."
      : "Terjadi kesalahan autentikasi. Silakan coba lagi.")
  );
}
