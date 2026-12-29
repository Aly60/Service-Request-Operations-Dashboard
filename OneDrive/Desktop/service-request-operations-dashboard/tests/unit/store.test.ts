import { describe, expect, it } from "vitest";
import { OperationsStore } from "../../lib/store";
import type { ListParams } from "../../lib/domain";

const start = 1_700_000_000_000;
const params: ListParams = { search: "", status: "All", sort: "Id", direction: "asc", page: 1, pageSize: 8 };

describe("operations store", () => {
  it("seeds balanced statuses and supports filtering, sorting and pagination", () => {
    const store = new OperationsStore(start);
    expect(store.snapshot(start).Counts).toEqual({ Pending: 9, Accepted: 9, Completed: 9, Cancelled: 9 });
    const page = store.list({ ...params, status: "Pending", direction: "desc", page: 2, pageSize: 4 }, start);
    expect(page).toMatchObject({ Page: 2, PageSize: 4, Total: 9, TotalPages: 3 });
    expect(page.Items.every(item => item.Status === "Pending")).toBe(true);
    expect(page.Items.map(item => item.Id)).toEqual(["SR-1017", "SR-1013", "SR-1009", "SR-1005"]);
    expect(store.list({ ...params, search: "sr-1001", page: 9 }, start)).toMatchObject({ Page: 1, Total: 1 });
    expect(store.list({ ...params, search: "no matching customer" }, start).Items).toEqual([]);
  });

  it("cancels only pending requests and publishes an immutable event", () => {
    const store = new OperationsStore(start);
    expect(store.cancel("missing", start)).toEqual({ result: "missing" });
    expect(store.cancel("SR-1002", start)).toEqual({ result: "conflict" });
    const result = store.cancel("SR-1001", start + 1);
    expect(result).toMatchObject({ result: "ok", request: { Id: "SR-1001", Status: "Cancelled", Version: 1 } });
    expect(store.cancel("SR-1001", start + 2)).toEqual({ result: "conflict" });
    expect(store.snapshot(start + 2).Counts).toMatchObject({ Pending: 8, Cancelled: 10 });
    const first = store.events(0, start + 15_000).Events[0];
    expect(first).toMatchObject({ EventId: "EV-1", EntityType: "Request", EntityId: "SR-1001", Sequence: 1, Data: { Status: "Cancelled", Version: 1 } });
    const providerEvent = store.events(1, start + 30_000).Events[0];
    const saved = structuredClone(providerEvent);
    store.snapshot(start + 120_000);
    expect(store.events(1, start + 120_000).Events[0]).toEqual(saved);
  });

  it("simulates ordered changes and requires a snapshot for expired or future cursors", () => {
    const store = new OperationsStore(start);
    const batch = store.events(0, start + 30_000);
    expect(batch.Events.map(event => event.EntityType)).toEqual(["Provider", "Provider", "Request"]);
    expect(batch.Events.map(event => event.Sequence)).toEqual([1, 2, 3]);
    expect(store.events(999, start + 30_000).ResetRequired).toBe(true);
    for (let tick = 120; tick <= 360; tick += 120) store.snapshot(start + tick * 15_000);
    expect(store.events(0, start + 360 * 15_000).ResetRequired).toBe(true);
    expect(store.events(store.snapshot(start + 360 * 15_000).Cursor, start + 360 * 15_000).Events).toEqual([]);
  });
});
