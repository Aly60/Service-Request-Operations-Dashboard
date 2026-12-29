import { apiFetch } from "./client";
import type { EventBatch, Snapshot } from "./domain";

export type LiveResult = { kind: "snapshot"; value: Snapshot } | { kind: "events"; value: EventBatch };

export async function readLiveUpdate(cursor: number | null, needsSnapshot: boolean, fetcher: typeof apiFetch = apiFetch, generation: number | null = null): Promise<LiveResult> {
  if (needsSnapshot || cursor === null) {
    return { kind: "snapshot", value: await fetcher<Snapshot>("/api/operations/snapshot") };
  }
  const batch = await fetcher<EventBatch>(`/api/operations/events?after=${cursor}`);
  if (batch.ResetRequired || (generation !== null && batch.Generation !== generation)) {
    return { kind: "snapshot", value: await fetcher<Snapshot>("/api/operations/snapshot") };
  }
  return { kind: "events", value: batch };
}
