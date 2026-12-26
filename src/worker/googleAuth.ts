export const GOOGLE_OAUTH_COOKIE = "karatku_google_oauth";
const GOOGLE_AUTH_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";

export interface GoogleOAuthCookiePayload {
  state: string;
  nonce: string;
}

export function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function generateRandomToken(byteLength = 24): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return toBase64Url(bytes);
}

export async function sha256Hex(value: string): Promise<string> {
  const data = new TextEncoder().encode(value);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  const hashBytes = new Uint8Array(hashBuffer);
  return Array.from(hashBytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function timingSafeEqualString(a: string, b: string): boolean {
  const bytesA = new TextEncoder().encode(a);
  const bytesB = new TextEncoder().encode(b);
  const maxLen = Math.max(bytesA.length, bytesB.length);
  let diff = bytesA.length ^ bytesB.length;
  for (let i = 0; i < maxLen; i++) {
    diff |= (bytesA[i] ?? 0) ^ (bytesB[i] ?? 0);
  }
  return diff === 0;
}

export function buildGoogleAuthUrl(params: {
  clientId: string;
  redirectUri: string;
  state: string;
  hashedNonce: string;
}): string {
  const url = new URL(GOOGLE_AUTH_ENDPOINT);
  url.searchParams.set("client_id", params.clientId);
  url.searchParams.set("redirect_uri", params.redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "openid email profile");
  url.searchParams.set("state", params.state);
  url.searchParams.set("nonce", params.hashedNonce);
  url.searchParams.set("prompt", "select_account");
  return url.toString();
}

export function encodeOAuthCookiePayload(
  payload: GoogleOAuthCookiePayload,
): string {
  return `${payload.state}.${payload.nonce}`;
}

export function parseOAuthCookie(
  cookieHeader: string | undefined,
): GoogleOAuthCookiePayload | null {
  if (!cookieHeader) return null;
  const parts = cookieHeader.split(";");
  for (const part of parts) {
    const trimmed = part.trim();
    if (!trimmed.startsWith(`${GOOGLE_OAUTH_COOKIE}=`)) continue;
    const rawValue = trimmed.slice(GOOGLE_OAUTH_COOKIE.length + 1);
    const dotIndex = rawValue.indexOf(".");
    if (dotIndex <= 0 || dotIndex >= rawValue.length - 1) return null;
    const state = rawValue.slice(0, dotIndex);
    const nonce = rawValue.slice(dotIndex + 1);
    if (!state || !nonce) return null;
    return { state, nonce };
  }
  return null;
}

export function buildOAuthCookieHeader(
  payload: GoogleOAuthCookiePayload,
  isHttps: boolean,
  maxAgeSeconds = 600,
): string {
  const segments = [
    `${GOOGLE_OAUTH_COOKIE}=${encodeOAuthCookiePayload(payload)}`,
    "HttpOnly",
    "SameSite=Lax",
    "Path=/api/auth/google",
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (isHttps) segments.push("Secure");
  return segments.join("; ");
}

export function buildClearOAuthCookieHeader(isHttps: boolean): string {
  const segments = [
    `${GOOGLE_OAUTH_COOKIE}=`,
    "HttpOnly",
    "SameSite=Lax",
    "Path=/api/auth/google",
    "Max-Age=0",
  ];
  if (isHttps) segments.push("Secure");
  return segments.join("; ");
}

export async function exchangeGoogleCodeForIdToken(params: {
  code: string;
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  fetchImpl?: typeof fetch;
}): Promise<{ idToken: string }> {
  const fetcher = params.fetchImpl ?? fetch;
  const body = new URLSearchParams({
    code: params.code,
    client_id: params.clientId,
    client_secret: params.clientSecret,
    redirect_uri: params.redirectUri,
    grant_type: "authorization_code",
  });

  const response = await fetcher(GOOGLE_TOKEN_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: body.toString(),
  });

  const data = (await response.json().catch(() => ({}))) as {
    id_token?: string;
    error?: string;
    error_description?: string;
  };

  if (!response.ok || !data.id_token) {
    throw new Error(
      data.error_description || data.error || `Google token exchange failed (${response.status})`,
    );
  }

  return { idToken: data.id_token };
}
