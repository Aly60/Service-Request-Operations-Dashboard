"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "../lib/client";
import type { LoginRequest, SessionInfo } from "../lib/domain";
import { Icon } from "./Icon";

export function LoginForm({ reason, nextPath }: { reason?: string; nextPath: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setError(null);
    setPending(true);
    try {
      const payload: LoginRequest = { Email: email.trim(), Password: password };
      await apiFetch<SessionInfo>("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        skipAuthRedirect: true,
      });
      queryClient.clear();
      router.replace(nextPath);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to sign in.");
      setPending(false);
    }
  }

  return (
    <main className="auth-shell">
      <section className="auth-card" aria-labelledby="login-title">
        <div className="auth-brand">
          <span className="brand-mark"><Icon name="route" /></span>
          <div>
            <p className="eyebrow">Service operations</p>
            <h1 id="login-title" className="auth-title">Sign in to Dispatch Console</h1>
          </div>
        </div>
        <p className="auth-subtitle">
          Authenticate with a seeded operations account to view live requests and provider telemetry.
        </p>

        {reason === "expired" && (
          <div className="auth-notice auth-notice-warning" role="alert">
            Your session has expired. Please sign in again to continue.
          </div>
        )}
        {reason === "signed_out" && (
          <div className="auth-notice auth-notice-info" role="status">
            You have been signed out.
          </div>
        )}
        {error && (
          <div className="inline-error auth-error" role="alert">
            {error}
          </div>
        )}

        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          <div className="auth-field">
            <label htmlFor="email">Work email</label>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="username"
              placeholder="admin@dispatch.local"
              value={email}
              onChange={event => setEmail(event.target.value)}
              required
              disabled={pending}
            />
          </div>
          <div className="auth-field">
            <label htmlFor="password">Password</label>
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              placeholder="Enter account password"
              value={password}
              onChange={event => setPassword(event.target.value)}
              required
              disabled={pending}
            />
          </div>
          <button type="submit" className="primary-button auth-submit" disabled={pending}>
            {pending ? "Signing in…" : "Sign in"}
          </button>
        </form>

        <aside className="auth-accounts" aria-label="Seeded test roles">
          <h2>Seeded test accounts</h2>
          <ul>
            <li>
              <strong>Operations Admin</strong>
              <span><code>admin@dispatch.local</code> — Full dashboard access &amp; pending request cancellation</span>
            </li>
            <li>
              <strong>Read-only Viewer</strong>
              <span><code>viewer@dispatch.local</code> — Read-only queue, details, and provider map access</span>
            </li>
          </ul>
          <p className="auth-accounts-note">
            Test account credentials are documented in <code>README.md</code>.
          </p>
        </aside>
      </section>
    </main>
  );
}
