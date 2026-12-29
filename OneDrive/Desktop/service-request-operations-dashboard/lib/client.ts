import type { ApiError, OperationsEvent, Provider } from "./domain";

export class ApiHttpError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiHttpError";
    this.status = status;
  }
}

export type ApiFetchOptions = RequestInit & {
  skipAuthRedirect?: boolean;
};

const unauthorizedListeners = new Set<() => void>();

/** Subscribes to global 401 Unauthorized responses from authenticated API requests. */
export function subscribeUnauthorizedSession(listener: () => void): () => void {
  unauthorizedListeners.add(listener);
  return () => {
    unauthorizedListeners.delete(listener);
  };
}

export async function apiFetch<T>(url: string, init?: ApiFetchOptions): Promise<T> {
  const { skipAuthRedirect, ...requestInit } = init ?? {};
  const response = await fetch(url, { ...requestInit, cache: "no-store" });
  if (!response.ok) {
    const body = await response.json().catch(() => null) as ApiError | null;
    const message = body?.Message ?? `Request failed (${response.status}).`;
    if (response.status === 401 && !skipAuthRedirect) {
      for (const listener of unauthorizedListeners) listener();
    }
    throw new ApiHttpError(message, response.status);
  }
  return response.json() as Promise<T>;
}

export function applyProviderEvents(providers: Provider[], events: OperationsEvent[]): Provider[] {
  const byId = new Map(providers.map(provider => [provider.Id, provider]));
  for (const event of events) {
    if (event.EntityType !== "Provider") continue;
    const current = byId.get(event.EntityId);
    if (!current || event.Sequence > current.Version) byId.set(event.EntityId, event.Data);
  }
  return Array.from(byId.values());
}

export function newerRequest<T extends { Version: number }>(current: T | undefined, incoming: T): T {
  return !current || incoming.Version > current.Version ? incoming : current;
}
