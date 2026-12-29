import { randomBytes } from "node:crypto";

const globalSecret = globalThis as typeof globalThis & { __authDevSecret?: Uint8Array };

/** Returns the server-side HMAC signing secret bytes, never accessible in client bundles. */
export function getSessionSecretBytes(): Uint8Array {
  if (typeof window !== "undefined") {
    throw new Error("Session signing secret cannot be accessed in client code.");
  }

  const configured = process.env.AUTH_SECRET?.trim();
  if (configured) {
    return new TextEncoder().encode(configured);
  }

  if (process.env.NODE_ENV === "production") {
    throw new Error("AUTH_SECRET environment variable must be configured in production.");
  }

  // Generate an ephemeral CSPRNG key for local zero-config development/testing.
  globalSecret.__authDevSecret ??= new Uint8Array(randomBytes(32));
  return globalSecret.__authDevSecret;
}

/** Indicates whether an explicit AUTH_SECRET is configured via environment variables. */
export function hasConfiguredAuthSecret(): boolean {
  return Boolean(process.env.AUTH_SECRET?.trim());
}
