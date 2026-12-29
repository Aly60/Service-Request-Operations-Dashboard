"use client";

import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch, applyProviderEvents, newerRequest } from "../lib/client";
import type { Provider, ServiceRequest } from "../lib/domain";
import { readLiveUpdate, type LiveResult } from "../lib/live";

export function useLiveOperations(options?: { enabled?: boolean }) {
  const enabled = options?.enabled ?? true;
  const client = useQueryClient();
  const cursor = useRef<number | null>(null);
  const generation = useRef<number | null>(null);
  const needsSnapshot = useRef(true);
  const processed = useRef<LiveResult | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const live = useQuery({
    queryKey: ["live-operations"],
    enabled,
    queryFn: async (): Promise<LiveResult> => {
      try {
        return await readLiveUpdate(cursor.current, needsSnapshot.current, apiFetch, generation.current);
      } catch (error) {
        needsSnapshot.current = true;
        throw error;
      }
    },
    refetchInterval: enabled ? 5_000 : false,
    refetchIntervalInBackground: enabled,
    retry: false,
    structuralSharing: false,
  });

  useEffect(() => {
    const result = live.data;
    if (!result || processed.current === result) return;
    processed.current = result;
    if (result.kind === "snapshot") {
      const restarted = generation.current !== null && generation.current !== result.value.Generation;
      generation.current = result.value.Generation;
      cursor.current = result.value.Cursor;
      needsSnapshot.current = false;
      client.setQueryData(["providers"], result.value.Providers);
      client.setQueryData(["summary"], result.value.Counts);
      for (const request of result.value.Requests) {
        client.setQueryData<ServiceRequest>(["request", request.Id], current => restarted ? request : newerRequest(current, request));
      }
      void client.invalidateQueries({ queryKey: ["requests"] });
      return;
    }
    cursor.current = result.value.Cursor;
    const events = result.value.Events;
    if (!events.length) return;
    client.setQueryData<Provider[]>(["providers"], current => current ? applyProviderEvents(current, events) : current);
    let requestsChanged = false;
    for (const event of events) {
      if (event.EntityType === "Request") {
        requestsChanged = true;
        client.setQueryData<ServiceRequest>(["request", event.EntityId], current => newerRequest(current, event.Data));
      }
    }
    if (requestsChanged) {
      void client.invalidateQueries({ queryKey: ["requests"] });
      void client.invalidateQueries({ queryKey: ["summary"] });
    }
  }, [client, live.data]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 10_000);
    return () => window.clearInterval(timer);
  }, []);

  const providers = useQuery({
    queryKey: ["providers"],
    enabled,
    queryFn: () => apiFetch<Provider[]>("/api/providers"),
  });
  return { providers, now, live };
}
