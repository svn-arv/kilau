import type { EmailOtpType } from "@supabase/supabase-js";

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
      message: formatAuthError(errorDesc),
    };
  }

  const tokenHash = query.get("token_hash")?.trim() ?? "";
  const rawType = query.get("type")?.trim() ?? "";

  if (!tokenHash || !isAuthConfirmType(rawType)) {
    return {
      active: true,
      status: "error",
      message: "Tautan verifikasi tidak lengkap atau tidak valid. Minta tautan baru dari halaman masuk.",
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

export function getAuthConfirmCopy(type: AuthConfirmType): AuthConfirmCopy {
  switch (type) {
    case "signup":
    case "email":
      return {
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
      return {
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
      return {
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
      return {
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
      return {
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

export function formatAuthError(rawMessage: string): string {
  const msg = rawMessage.trim();
  const lower = msg.toLowerCase();

  if (
    lower.includes("expired") ||
    lower.includes("otp_expired") ||
    lower.includes("invalid or has expired") ||
    lower.includes("token has expired")
  ) {
    return "Tautan sudah kedaluwarsa atau pernah digunakan. Silakan minta tautan baru.";
  }
  if (lower.includes("invalid login credentials")) {
    return "Email atau password tidak sesuai.";
  }
  if (lower.includes("email not confirmed")) {
    return "Email Anda belum dikonfirmasi. Cek kotak masuk atau kirim ulang email verifikasi.";
  }
  if (lower.includes("user already registered")) {
    return "Email ini sudah terdaftar. Silakan masuk atau gunakan Lupa Password.";
  }
  if (lower.includes("rate limit") || lower.includes("security purposes")) {
    return "Terlalu banyak permintaan. Tunggu sebentar lalu coba lagi.";
  }
  if (lower.includes("password should be at least")) {
    return "Password minimal harus 6 karakter.";
  }

  return msg || "Terjadi kesalahan autentikasi. Silakan coba lagi.";
}
