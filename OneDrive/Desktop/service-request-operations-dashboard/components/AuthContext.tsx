"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { hasPermission } from "../lib/auth/permissions";
import { apiFetch, subscribeUnauthorizedSession } from "../lib/client";
import type { AuthUser, SessionInfo } from "../lib/domain";

type AuthContextValue = {
  user: AuthUser;
  expiresAt: string;
  canCancel: boolean;
  sessionExpired: boolean;
  signingOut: boolean;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({
  initialUser,
  initialExpiresAt,
  children,
}: {
  initialUser: AuthUser;
  initialExpiresAt: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [user, setUser] = useState<AuthUser>(initialUser);
  const [expiresAt, setExpiresAt] = useState<string>(initialExpiresAt);
  const [sessionExpired, setSessionExpired] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const redirectingRef = useRef(false);

  const handleSessionExpired = useCallback(() => {
    if (redirectingRef.current) return;
    redirectingRef.current = true;
    setSessionExpired(true);
    void queryClient.cancelQueries();
    queryClient.clear();
    void apiFetch<{ Message: string }>("/api/auth/logout", {
      method: "POST",
      skipAuthRedirect: true,
    })
      .catch(() => {
        // Ignore logout cleanup failure during expiry redirect.
      })
      .finally(() => {
        router.replace("/login?reason=expired");
        router.refresh();
      });
  }, [queryClient, router]);

  useEffect(() => {
    return subscribeUnauthorizedSession(handleSessionExpired);
  }, [handleSessionExpired]);

  useEffect(() => {
    const expiryMs = Date.parse(expiresAt);
    if (!Number.isFinite(expiryMs)) return;
    const delay = Math.max(0, expiryMs - Date.now());
    // Cap timer to 32-bit signed max delay (~24.8 days) for Node/browser compatibility.
    const boundedDelay = Math.min(delay, 2_147_483_647);
    const timer = window.setTimeout(() => {
      if (Date.now() >= expiryMs) handleSessionExpired();
    }, boundedDelay);
    return () => window.clearTimeout(timer);
  }, [expiresAt, handleSessionExpired]);

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState !== "visible" || redirectingRef.current || signingOut) return;
      void apiFetch<SessionInfo>("/api/auth/me")
        .then(session => {
          setUser(session.User);
          setExpiresAt(session.ExpiresAt);
        })
        .catch(() => {
          // 401 is handled globally by subscribeUnauthorizedSession.
        });
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => document.removeEventListener("visibilitychange", onVisibilityChange);
  }, [signingOut]);

  const signOut = useCallback(async () => {
    if (signingOut || redirectingRef.current) return;
    redirectingRef.current = true;
    setSigningOut(true);
    try {
      await apiFetch<{ Message: string }>("/api/auth/logout", {
        method: "POST",
        skipAuthRedirect: true,
      });
    } catch {
      // Proceed to clear local client state and redirect even if logout request fails.
    } finally {
      void queryClient.cancelQueries();
      queryClient.clear();
      router.replace("/login?reason=signed_out");
      router.refresh();
    }
  }, [queryClient, router, signingOut]);

  const value = useMemo<AuthContextValue>(() => ({
    user,
    expiresAt,
    canCancel: hasPermission(user.Role, "requests:cancel"),
    sessionExpired,
    signingOut,
    signOut,
  }), [expiresAt, sessionExpired, signOut, signingOut, user]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

/** Accesses the authenticated session context inside Dashboard client components. */
export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider.");
  }
  return context;
}
