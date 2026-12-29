export const SESSION_COOKIE_NAME = "dispatch_session";

const SESSION_ID_PATTERN = /^[A-Za-z0-9_-]{16,128}$/;

export type ParsedSessionToken = {
  sessionId: string;
  expiresAtMs: number;
  signature: string;
  signingInput: string;
};

export type TokenVerificationResult =
  | { ok: true; sessionId: string; expiresAtMs: number }
  | { ok: false; reason: "missing" | "expired" | "invalid"; sessionId?: string };

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromBase64Url(value: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) return null;
  const padded = value.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (value.length % 4)) % 4);
  try {
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}

async function importHmacKey(secretBytes: Uint8Array, usage: KeyUsage): Promise<CryptoKey> {
  const keyBytes = new Uint8Array(secretBytes);
  return crypto.subtle.importKey("raw", keyBytes, { name: "HMAC", hash: "SHA-256" }, false, [usage]);
}

/** Signs a session ID and expiration timestamp using HMAC-SHA256. */
export async function signSessionToken(
  sessionId: string,
  expiresAtMs: number,
  secretBytes: Uint8Array,
): Promise<string> {
  const signingInput = `${sessionId}.${expiresAtMs}`;
  const key = await importHmacKey(secretBytes, "sign");
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(signingInput));
  return `${signingInput}.${toBase64Url(new Uint8Array(signature))}`;
}

/** Parses token structure without verifying cryptographic signature. */
export function parseSessionToken(rawToken: string | undefined): ParsedSessionToken | null {
  if (!rawToken) return null;
  const parts = rawToken.split(".");
  if (parts.length !== 3) return null;
  const [sessionId, rawExpiresAt, signature] = parts;
  if (!SESSION_ID_PATTERN.test(sessionId) || !signature) return null;
  const expiresAtMs = Number(rawExpiresAt);
  if (!Number.isSafeInteger(expiresAtMs) || expiresAtMs <= 0) return null;
  return { sessionId, expiresAtMs, signature, signingInput: `${sessionId}.${rawExpiresAt}` };
}

/** Verifies token structure, constant-time HMAC-SHA256 signature, and expiration timestamp. */
export async function verifySessionToken(
  rawToken: string | undefined,
  secretBytes: Uint8Array,
  now = Date.now(),
): Promise<TokenVerificationResult> {
  if (!rawToken) return { ok: false, reason: "missing" };
  const parsed = parseSessionToken(rawToken);
  if (!parsed) return { ok: false, reason: "invalid" };

  const signatureBytes = fromBase64Url(parsed.signature);
  if (!signatureBytes) return { ok: false, reason: "invalid", sessionId: parsed.sessionId };

  const key = await importHmacKey(secretBytes, "verify");
  const validSignature = await crypto.subtle.verify(
    "HMAC",
    key,
    new Uint8Array(signatureBytes),
    new TextEncoder().encode(parsed.signingInput),
  );
  if (!validSignature) return { ok: false, reason: "invalid", sessionId: parsed.sessionId };
  if (parsed.expiresAtMs <= now) return { ok: false, reason: "expired", sessionId: parsed.sessionId };

  return { ok: true, sessionId: parsed.sessionId, expiresAtMs: parsed.expiresAtMs };
}
