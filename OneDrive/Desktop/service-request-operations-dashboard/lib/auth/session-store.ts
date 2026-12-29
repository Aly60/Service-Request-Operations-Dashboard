import { randomBytes } from "node:crypto";
import type { AuthUser } from "../domain";

const DEFAULT_SESSION_TTL_SECONDS = 1800;

export type SessionRecord = {
  SessionId: string;
  User: AuthUser;
  IssuedAt: number;
  ExpiresAt: number;
  Revoked: boolean;
};

export type SessionLookupResult =
  | { ok: true; record: SessionRecord }
  | { ok: false; reason: "expired" | "invalid" };

/** Resolves configured session lifetime in milliseconds from SESSION_TTL_SECONDS. */
export function getSessionTtlMs(): number {
  const raw = process.env.SESSION_TTL_SECONDS;
  if (!raw) return DEFAULT_SESSION_TTL_SECONDS * 1000;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed <= 0) return DEFAULT_SESSION_TTL_SECONDS * 1000;
  return Math.floor(parsed * 1000);
}

/** In-memory server session registry enabling instant logout revocation and expiration checks. */
export class SessionStore {
  private readonly sessions = new Map<string, SessionRecord>();

  create(user: AuthUser, now = Date.now(), ttlMs = getSessionTtlMs()): SessionRecord {
    const SessionId = randomBytes(24).toString("base64url");
    const record: SessionRecord = {
      SessionId,
      User: { ...user },
      IssuedAt: now,
      ExpiresAt: now + ttlMs,
      Revoked: false,
    };
    this.sessions.set(SessionId, record);
    return structuredClone(record);
  }

  verify(sessionId: string, now = Date.now()): SessionLookupResult {
    const record = this.sessions.get(sessionId);
    if (!record || record.Revoked) return { ok: false, reason: "invalid" };
    if (record.ExpiresAt <= now) {
      this.sessions.delete(sessionId);
      return { ok: false, reason: "expired" };
    }
    return { ok: true, record: structuredClone(record) };
  }

  revoke(sessionId: string): void {
    const record = this.sessions.get(sessionId);
    if (record) {
      record.Revoked = true;
      this.sessions.delete(sessionId);
    }
  }

  clear(): void {
    this.sessions.clear();
  }
}

const globalSessionStore = globalThis as typeof globalThis & { __sessionStore?: SessionStore };
export const sessionStore = (globalSessionStore.__sessionStore ??= new SessionStore());
