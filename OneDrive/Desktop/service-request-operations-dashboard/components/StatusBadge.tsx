import type { RequestStatus } from "../lib/domain";

export function StatusBadge({ status }: { status: RequestStatus }) {
  return <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold status-${status.toLowerCase()}`}><span className="status-dot" />{status}</span>;
}
