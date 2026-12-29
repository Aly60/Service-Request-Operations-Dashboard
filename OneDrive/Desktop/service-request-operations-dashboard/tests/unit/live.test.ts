import { describe, expect, it, vi } from "vitest";
import { applyProviderEvents, newerRequest, type apiFetch } from "../../lib/client";
import { readLiveUpdate } from "../../lib/live";
import { OperationsStore } from "../../lib/store";

const start = 1_700_000_000_000;

describe("live synchronization", () => {
  it("ignores duplicate and older provider and request updates", () => {
    const store = new OperationsStore(start);
    const initial = store.snapshot(start);
    const first = store.events(0, start + 15_000).Events[0];
    const later = store.events(0, start + 105_000).Events.findLast(event => event.EntityId === first.EntityId && event.EntityType === "Provider")!;
    const providers = applyProviderEvents(initial.Providers, [later, first, later]);
    expect(providers.find(provider => provider.Id === first.EntityId)?.Version).toBe(later.Sequence);
    const request = initial.Requests[0];
    const updated = { ...request, Version: 10, Status: "Cancelled" as const };
    expect(newerRequest(updated, request)).toBe(updated);
    expect(newerRequest(updated, updated)).toBe(updated);
  });

  it("loads a fresh snapshot on reconnect or when the journal cannot replay", async () => {
    const snapshot = new OperationsStore(start).snapshot(start);
    const fetcher = vi.fn(async (url: string) => url.includes("/events") ? { Events: [], Cursor: 0, ResetRequired: true } : snapshot) as unknown as typeof apiFetch;
    expect(await readLiveUpdate(5, true, fetcher)).toEqual({ kind: "snapshot", value: snapshot });
    expect(await readLiveUpdate(5, false, fetcher)).toEqual({ kind: "snapshot", value: snapshot });
    expect(fetcher).toHaveBeenCalledWith("/api/operations/events?after=5");
  });

  it("resynchronizes when the server restarts even if the cursor is still valid", async () => {
    const store = new OperationsStore(start + 1);
    const snapshot = store.snapshot(start + 1);
    const fetcher = vi.fn(async (url: string) => url.includes("/events") ? store.events(0, start + 1) : snapshot) as unknown as typeof apiFetch;
    expect(await readLiveUpdate(0, false, fetcher, start)).toEqual({ kind: "snapshot", value: snapshot });
  });
});
