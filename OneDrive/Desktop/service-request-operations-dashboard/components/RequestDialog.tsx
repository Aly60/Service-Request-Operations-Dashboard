"use client";

import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch, newerRequest } from "../lib/client";
import type { ServiceRequest } from "../lib/domain";
import { formatDate } from "../lib/format";
import { useAuth } from "./AuthContext";
import { Icon } from "./Icon";
import { StatusBadge } from "./StatusBadge";

export function RequestDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const { canCancel, signingOut, sessionExpired } = useAuth();
  const dialog = useRef<HTMLDialogElement>(null);
  const client = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const [success, setSuccess] = useState(false);
  const detail = useQuery({
    queryKey: ["request", id],
    enabled: !signingOut && !sessionExpired,
    queryFn: () => apiFetch<ServiceRequest>(`/api/requests/${encodeURIComponent(id)}`),
  });
  const cancel = useMutation({
    mutationFn: () => apiFetch<ServiceRequest>(`/api/requests/${encodeURIComponent(id)}/cancel`, { method: "POST" }),
    onSuccess: request => {
      client.setQueryData<ServiceRequest>(["request", id], current => newerRequest(current, request));
      void client.invalidateQueries({ queryKey: ["requests"] });
      void client.invalidateQueries({ queryKey: ["summary"] });
      setConfirming(false);
      setSuccess(true);
    },
    onError: () => { void client.invalidateQueries({ queryKey: ["request", id] }); },
  });

  useEffect(() => {
    const element = dialog.current;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    element?.showModal();
    return () => { element?.close(); previousFocus?.focus(); };
  }, []);

  const request = detail.data;
  return <dialog ref={dialog} className="request-dialog" aria-labelledby="dialog-title" onCancel={event => {
    event.preventDefault();
    if (!cancel.isPending) onClose();
  }} onClick={event => { if (event.target === event.currentTarget && !cancel.isPending) onClose(); }}>
    <div className="dialog-content">
      <div className="dialog-heading">
        <div><p className="eyebrow">Request details</p><h2 id="dialog-title">{id}</h2></div>
        <button className="icon-button" aria-label="Close request details" onClick={onClose} disabled={cancel.isPending}><Icon name="close" /></button>
      </div>
      {detail.isPending ? <p className="state-message" role="status">Loading request details…</p> : detail.isError && !request ?
        <div className="state-message" role="alert"><p>{detail.error.message}</p><button className="text-button" onClick={() => void detail.refetch()}>Retry</button></div> : request && <>
          <div className="detail-status"><StatusBadge status={request.Status} />{success && <span className="success-text" role="status">Request cancelled.</span>}</div>
          <dl className="detail-grid">
            <div><dt>Customer</dt><dd>{request.Customer}</dd></div>
            <div><dt>Assigned provider</dt><dd>{request.ProviderName ?? "Unassigned"}</dd></div>
            <div><dt>Created (UTC)</dt><dd>{formatDate(request.CreatedAt)}</dd></div>
            <div><dt>Last updated (UTC)</dt><dd>{formatDate(request.UpdatedAt)}</dd></div>
            <div><dt>Pickup coordinates</dt><dd>{request.Pickup.Latitude.toFixed(4)}, {request.Pickup.Longitude.toFixed(4)}</dd></div>
            <div><dt>Destination coordinates</dt><dd>{request.Destination.Latitude.toFixed(4)}, {request.Destination.Longitude.toFixed(4)}</dd></div>
          </dl>
          {confirming && canCancel ? <div className="confirm-box">
            <h3>Cancel this request?</h3><p>This changes the request status to Cancelled.</p>
            {cancel.isError && <p className="error-text" role="alert">{cancel.error.message}</p>}
            <div className="dialog-actions">
              <button className="secondary-button" onClick={() => { setConfirming(false); cancel.reset(); }} disabled={cancel.isPending}>Keep request</button>
              <button className="danger-button" onClick={() => cancel.mutate()} disabled={cancel.isPending}>{cancel.isPending ? "Cancelling…" : "Confirm cancellation"}</button>
            </div>
          </div> : request.Status === "Pending" && (canCancel ? <div className="dialog-actions">
            <button className="danger-button" onClick={() => { cancel.reset(); setConfirming(true); }}>Cancel request</button>
          </div> : <p className="readonly-notice" role="status">Read-only access: only an Operations Admin can cancel pending requests.</p>)}
        </>}
    </div>
  </dialog>;
}
