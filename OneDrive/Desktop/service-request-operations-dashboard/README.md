# Dispatch Console

A standalone service request operations dashboard built with Next.js App Router, React, TypeScript, Tailwind CSS, TanStack Query, and TanStack Table. It runs locally with synthetic data and no external map service.

## Setup

Use Node.js 22 or newer and npm. From this directory, run the following commands.

```sh
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Unauthenticated requests redirect to `/login`. No environment file is required for local development (an ephemeral server-side signing secret is generated automatically in dev/test mode). See `.env.example` for optional environment variables (`AUTH_SECRET`, `SESSION_TTL_SECONDS`, `COOKIE_SECURE`, `OPERATIONS_SIMULATION`).

The simulator starts when the server first handles an authenticated operations request. Restarting the server resets in-memory requests, providers, and active sessions.

## Seeded Test Accounts

Two synthetic local accounts are seeded on the server using salted `scrypt` password hashes (never exposed in client bundles):

| Role | Email | Password | Capabilities |
| --- | --- | --- | --- |
| `Operations Admin` | `admin@dispatch.local` | `AdminDispatch!2026` | View dashboard, inspect requests, cancel `Pending` requests |
| `Read-only Viewer` | `viewer@dispatch.local` | `ViewerDispatch!2026` | View dashboard and request details (read-only; cancellation returns `403`) |

## Verification

```sh
npm run typecheck
npm run lint
npm test
npx playwright install chromium
npm run test:e2e
npm run build
```

The browser tests start a dedicated development server on port 3100 and pause simulated changes to keep the scenarios repeatable. Stop any process already using that port before running them. Playwright installs its browser separately from npm dependencies.

For a local production build demonstration over HTTP, set `AUTH_SECRET` (and `COOKIE_SECURE=false` if testing over plain `http://localhost:3000`) and run `npm run build` followed by `npm start`.

## Features

- Protected dashboard route (`/`) and sign-in flow (`/login`) with role badges, sign-out revocation, and automatic expired-session handling.
- Role-based access control enforced on both the API (`401` / `403`) and UI (`Operations Admin` vs `Read-only Viewer`).
- Four status summaries and a searchable, sortable, paginated request queue.
- Request details with coordinates and timestamps, plus a confirmed cancellation flow for pending requests (Admin only).
- A selectable coordinate view of six providers with status, location freshness, and connection feedback.
- A deterministic simulator for provider movement and request transitions. The API holds the current state and the interface polls for changes every five seconds.
- Loading, empty, error, and retry states, responsive layouts, keyboard-operable controls, and a native modal dialog.

## Architecture

The application uses Server Components (`app/page.tsx`, `app/login/page.tsx`) for initial session verification and Client Components for interactive views. TanStack Query owns remote data and mutation state. TanStack Table controls the queue UI while filtering, sorting, and pagination happen on the API. Responses use PascalCase fields.

`lib/store.ts` holds the in-memory simulator and bounded event journal. `lib/seed.ts` creates 36 requests across the four statuses and six providers. Each elapsed 15-second step advances the simulator when the API is read. Request changes and provider updates share a monotonically increasing sequence within the server process.

The client first loads an atomic snapshot, then polls events after its cursor. Provider and request versions prevent older or duplicate updates from replacing newer data. A failed poll triggers a fresh snapshot on recovery, while a `401` response immediately halts polling, clears cached queries, and redirects to `/login?reason=expired`.

## Local API

| Method | Endpoint | Purpose | Auth / Role |
| --- | --- | --- | --- |
| POST | `/api/auth/login` | Start a seeded test session and set `HttpOnly` cookie | Public (CSRF-checked) |
| GET | `/api/auth/me` | Retrieve current user and role | Authenticated (`401` if not) |
| POST | `/api/auth/logout` | Revoke server session and clear cookie | Public (CSRF-checked) |
| GET | `/api/requests` | List requests using `search`, `status`, `sort`, `direction`, `page`, and `pageSize` | Authenticated (`401`) |
| GET | `/api/requests/summary` | Count requests by status | Authenticated (`401`) |
| GET | `/api/requests/:id` | Read request details | Authenticated (`401`) |
| POST | `/api/requests/:id/cancel` | Cancel a pending request | `Operations Admin` (`401`/`403`) |
| GET | `/api/providers` | Read current provider locations and statuses | Authenticated (`401`) |
| GET | `/api/operations/snapshot` | Read the current state and cursor together | Authenticated (`401`) |
| GET | `/api/operations/events?after=0` | Read changes after a cursor | Authenticated (`401`) |

Valid sort fields are `Id`, `Customer`, `ProviderName`, `Status`, `CreatedAt`, and `UpdatedAt`. Sort direction is `asc` or `desc`. Status is `All` or one of the four request statuses. Invalid list parameters return `400`, missing or expired sessions return `401`, unauthorized role actions or cross-site `POST` requests return `403`, missing requests return `404`, and cancellation of a non-pending request returns `409`.

## Security Architecture & Production Guidance

- **Current Demo Safeguards**:
  - **Session Cookies**: `dispatch_session` is signed with HMAC-SHA256 (`crypto.subtle`) and issued with `HttpOnly`, `SameSite=Lax`, `Path=/`, and `Secure` (over HTTPS in production).
  - **Server-Side Revocation**: `lib/auth/session-store.ts` tracks active sessions so `POST /api/auth/logout` invalidates tokens immediately and expired sessions are rejected even if a cookie is replayed.
  - **Route & API Defense-in-Depth**: `proxy.ts` performs optimistic redirect checks on page navigation, `lib/auth/dal.ts` (`requireSession`) performs authoritative validation in Server Components, and every Route Handler enforces `authorizeApiRequest` independently.
  - **Secret Hygiene**: Credential verification uses salted `scrypt` hashes (`timingSafeEqual`) strictly on the server; no signing keys or passwords are bundled into client JavaScript.

- **How Production Would Handle Key Areas**:
  1. **Production Session Cookies**: Issue `__Host-dispatch_session` over TLS with `HttpOnly`, `Secure`, `SameSite=Lax` (or `Strict`), short-lived access sessions paired with rotating refresh tokens, and a shared distributed session store (e.g., Redis) for multi-instance revocation and sliding-window renewal.
  2. **CSRF Protection**: Combine `SameSite` cookies and `Origin` / `Sec-Fetch-Site` Fetch Metadata validation (already implemented in `lib/auth/csrf.ts`) with per-session anti-CSRF Synchronizer Tokens or Double-Submit Cookies (`X-CSRF-Token`) if any cross-subdomain or legacy browser flows are supported.
  3. **Backend Authorization & Auditing**: Never trust client UI state or unverified cookie claims. Enforce RBAC and resource-level ownership/tenant checks inside backend service boundaries, log privileged mutations (such as request cancellations) with actor ID and timestamp, enforce rate limiting/lockouts on `/api/auth/login`, and manage signing keys via a KMS or Secrets Manager with key rotation (`kid`).

## Limitations and Assumptions

- State (`OperationsStore` and `SessionStore`) is process-local in memory and resets on server restart; multiple server processes do not share sessions or simulation state.
- `AUTH_SECRET` falls back to an ephemeral in-memory random key when `NODE_ENV !== "production"` so local `npm run dev` requires zero setup; in production (`NODE_ENV === "production"`), `AUTH_SECRET` is mandatory.
- The map is a schematic coordinate view without external geographic tiles. The simulator pauses when there are no API reads and catches up by at most 120 steps after a long idle period. Set `OPERATIONS_SIMULATION=paused` to disable simulated steps for repeatable local checks.

## AI Assistance

OpenAI Codex assisted with the initial application scaffold, and Google Antigravity assisted with authentication, role-based authorization, session security, tests, and documentation. Review all source code and verification results before submitting.
