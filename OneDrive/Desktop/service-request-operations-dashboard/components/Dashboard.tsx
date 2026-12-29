"use client";

import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "../lib/client";
import { statuses, type AuthUser, type Counts } from "../lib/domain";
import { useLiveOperations } from "../hooks/useLiveOperations";
import { AuthProvider, useAuth } from "./AuthContext";
import { Icon, type IconName } from "./Icon";
import { ProviderMap } from "./ProviderMap";
import { RequestTable } from "./RequestTable";

const statusIcons: Record<(typeof statuses)[number], IconName> = { Pending: "clock", Accepted: "check", Completed: "done", Cancelled: "cancel" };
const descriptions: Record<(typeof statuses)[number], string> = {
  Pending: "Awaiting action", Accepted: "Assigned to provider", Completed: "Service delivered", Cancelled: "Closed by cancellation",
};

function DashboardContent() {
  const { user, signingOut, sessionExpired, signOut } = useAuth();
  const active = !signingOut && !sessionExpired;
  const summary = useQuery({
    queryKey: ["summary"],
    enabled: active,
    queryFn: () => apiFetch<Counts>("/api/requests/summary"),
  });
  const { providers, now, live } = useLiveOperations({ enabled: active });
  const connected = !live.isPending && !live.isError;
  const isAdmin = user.Role === "Operations Admin";

  return <>
    <header className="border-b border-divider bg-content">
      <div className="topbar-inner">
        <a href="#overview" className="brand" aria-label="Dispatch Console overview"><span className="brand-mark"><Icon name="route" /></span>
          <span><strong>Dispatch</strong><small>Operations console</small></span></a>
        <nav className="main-nav" aria-label="Dashboard navigation">
          <a href="#overview">Overview</a><a href="#requests">Requests</a><a href="#live-map">Provider map</a>
        </nav>
        <div className="topbar-actions">
          <span className={`connection-pill ${live.isError ? "disconnected" : ""}`} role="status"><span />{live.isPending ? "Connecting" : connected ? "Live connection" : "Disconnected"}</span>
          <div className="session-controls">
            <div className="user-identity">
              <span className="user-name">{user.Name}</span>
              <span className={`role-badge ${isAdmin ? "role-admin" : "role-viewer"}`}>{user.Role}</span>
            </div>
            <button type="button" className="signout-button" onClick={() => void signOut()} disabled={signingOut}>
              {signingOut ? "Signing out…" : "Sign out"}
            </button>
          </div>
        </div>
      </div>
    </header>
    <main id="overview" className="dashboard-shell">
      <div className="breadcrumb"><span>Operations</span><Icon name="chevron" /><strong>Overview</strong></div>
      <div className="page-heading"><div><p className="eyebrow">Operations workspace</p><h1>Service operations</h1>
        <p className="page-description">Monitor requests, manage the queue, and track providers in real time.</p></div>
        <div className="sync-label"><Icon name="pulse" /><span>Updates every 5 seconds</span></div></div>
      {live.isError && <div className="inline-error" role="alert">Live updates are disconnected. {live.error.message} <button className="text-button" onClick={() => void live.refetch()}>Reconnect</button></div>}
      <section className="mb-6 grid grid-cols-2 gap-2.5 md:grid-cols-4 md:gap-4" aria-label="Request status summary">
        {statuses.map(status => <article key={status} className={`summary-card summary-${status.toLowerCase()}`}>
          <div className="summary-top"><span className="summary-icon"><Icon name={statusIcons[status]} /></span><span className="summary-label">{status}</span></div>
          <div className="summary-value">{summary.data?.[status] ?? "—"}</div><p>{descriptions[status]}</p>
        </article>)}
      </section>
      {summary.isError && <div className="inline-error" role="alert">Summary unavailable. <button className="text-button" onClick={() => void summary.refetch()}>Retry</button></div>}
      <div className="workspace-grid">
        <RequestTable />
        <ProviderMap providers={providers.data ?? []} now={now} loading={providers.isPending} error={providers.isError ? providers.error.message : null} retry={() => void providers.refetch()} />
      </div>
      <footer className="dashboard-footer"><span>Dispatch Console</span><span>Local operations simulation</span></footer>
    </main>
  </>;
}

export function Dashboard({ initialUser, initialExpiresAt }: { initialUser: AuthUser; initialExpiresAt: string }) {
  return (
    <AuthProvider initialUser={initialUser} initialExpiresAt={initialExpiresAt}>
      <DashboardContent />
    </AuthProvider>
  );
}
