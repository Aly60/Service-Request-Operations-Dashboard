import { createSeed } from "./seed";
import { statuses, type Counts, type EventBatch, type ListParams, type OperationsEvent, type Provider, type RequestPage, type ServiceRequest, type Snapshot } from "./domain";

const TICK_MS = 15_000;
const JOURNAL_LIMIT = 256;

export class OperationsStore {
  private readonly startedAt: number;
  private tick = 0;
  private cursor = 0;
  private journal: OperationsEvent[] = [];
  private requests: ServiceRequest[];
  private providers: Provider[];

  constructor(now = Date.now(), private readonly simulate = true) {
    this.startedAt = now;
    const seed = createSeed(now);
    this.requests = seed.Requests;
    this.providers = seed.Providers;
  }

  private publish(event: Omit<Extract<OperationsEvent, { EntityType: "Provider" }>, "EventId" | "Sequence"> | Omit<Extract<OperationsEvent, { EntityType: "Request" }>, "EventId" | "Sequence">) {
    const Sequence = ++this.cursor;
    event.Data.Version = Sequence;
    this.journal.push(structuredClone({ ...event, EventId: `EV-${Sequence}`, Sequence }) as OperationsEvent);
    if (this.journal.length > JOURNAL_LIMIT) this.journal.shift();
  }

  private advance(now: number) {
    if (!this.simulate) return;
    const target = Math.max(0, Math.floor((now - this.startedAt) / TICK_MS));
    // Bound catch-up work after a long idle period.
    this.tick = Math.max(this.tick, target - 120);
    while (this.tick < target) {
      const tick = ++this.tick;
      const Timestamp = new Date(this.startedAt + tick * TICK_MS).toISOString();
      const provider = this.providers[(tick - 1) % this.providers.length];
      provider.Location = {
        Latitude: Math.min(30.095, Math.max(30.015, provider.Location.Latitude + (tick % 2 ? 0.001 : -0.001))),
        Longitude: Math.min(31.31, Math.max(31.205, provider.Location.Longitude + (tick % 3 ? 0.001 : -0.002))),
      };
      provider.LastLocationUpdate = Timestamp;
      this.publish({ EntityType: "Provider", EntityId: provider.Id, Timestamp, Data: provider });
      // Keep the first pending request available for the demonstration flow.
      if (tick % 2 === 0) {
        const request = this.requests.find((item, index) => index > 0 && item.Status === "Accepted")
          ?? this.requests.find((item, index) => index > 0 && item.Status === "Pending");
        if (request) {
          request.Status = request.Status === "Accepted" ? "Completed" : "Accepted";
          if (request.Status === "Accepted") {
            request.ProviderId = provider.Id;
            request.ProviderName = provider.Name;
          }
          request.UpdatedAt = Timestamp;
          this.publish({ EntityType: "Request", EntityId: request.Id, Timestamp, Data: request });
        }
      }
    }
  }

  private counts(): Counts {
    return Object.fromEntries(statuses.map(status => [status, this.requests.filter(item => item.Status === status).length])) as Counts;
  }

  list(params: ListParams, now = Date.now()): RequestPage {
    this.advance(now);
    const query = params.search.trim().toLowerCase();
    const items = this.requests.filter(item =>
      (params.status === "All" || item.Status === params.status) &&
      (!query || [item.Id, item.Customer, item.ProviderName ?? ""].some(value => value.toLowerCase().includes(query))));
    items.sort((a, b) => {
      const comparison = (a[params.sort] ?? "").localeCompare(b[params.sort] ?? "", "en", { numeric: true });
      return (comparison || a.Id.localeCompare(b.Id)) * (params.direction === "asc" ? 1 : -1);
    });
    const Total = items.length;
    const TotalPages = Math.max(1, Math.ceil(Total / params.pageSize));
    const Page = Math.min(params.page, TotalPages);
    return structuredClone({ Items: items.slice((Page - 1) * params.pageSize, Page * params.pageSize), Page, PageSize: params.pageSize, Total, TotalPages });
  }

  detail(id: string, now = Date.now()): ServiceRequest | null {
    this.advance(now);
    return structuredClone(this.requests.find(item => item.Id === id) ?? null);
  }

  cancel(id: string, now = Date.now()): { result: "missing" } | { result: "conflict" } | { result: "ok"; request: ServiceRequest } {
    this.advance(now);
    const request = this.requests.find(item => item.Id === id);
    if (!request) return { result: "missing" };
    if (request.Status !== "Pending") return { result: "conflict" };
    request.Status = "Cancelled";
    request.UpdatedAt = new Date(now).toISOString();
    this.publish({ EntityType: "Request", EntityId: id, Timestamp: request.UpdatedAt, Data: request });
    return { result: "ok", request: structuredClone(request) };
  }

  snapshot(now = Date.now()): Snapshot {
    this.advance(now);
    return structuredClone({ Requests: this.requests, Providers: this.providers, Counts: this.counts(), Cursor: this.cursor, Generation: this.startedAt });
  }

  events(after: number, now = Date.now()): EventBatch {
    this.advance(now);
    const earliest = this.journal[0]?.Sequence ?? this.cursor + 1;
    const ResetRequired = after < earliest - 1 || after > this.cursor;
    return structuredClone({ Events: ResetRequired ? [] : this.journal.filter(event => event.Sequence > after), Cursor: this.cursor, Generation: this.startedAt, ResetRequired });
  }
}

// Share the local simulator across route modules in one Node process, including development reloads.
const globalStore = globalThis as typeof globalThis & { __operationsStore?: OperationsStore };
export const operationsStore = globalStore.__operationsStore ??= new OperationsStore(Date.now(), process.env.OPERATIONS_SIMULATION !== "paused");
