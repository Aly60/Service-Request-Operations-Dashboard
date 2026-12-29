"use client";

import { useEffect, useMemo, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { flexRender, getCoreRowModel, useReactTable, type ColumnDef, type PaginationState, type SortingState } from "@tanstack/react-table";
import { apiFetch } from "../lib/client";
import { statuses, type RequestPage, type RequestStatus, type ServiceRequest, type SortField } from "../lib/domain";
import { formatDate } from "../lib/format";
import { useAuth } from "./AuthContext";
import { Icon } from "./Icon";
import { RequestDialog } from "./RequestDialog";
import { StatusBadge } from "./StatusBadge";

export function RequestTable() {
  const { signingOut, sessionExpired } = useAuth();
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<RequestStatus | "All">("All");
  const [sorting, setSorting] = useState<SortingState>([{ id: "CreatedAt", desc: true }]);
  const [pagination, setPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: 8 });
  const [selected, setSelected] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(search), 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  const params = useMemo(() => ({ search: query, status, sort: (sorting[0]?.id ?? "CreatedAt") as SortField,
    direction: sorting[0]?.desc ? "desc" : "asc", page: pagination.pageIndex + 1, pageSize: pagination.pageSize }),
  [query, status, sorting, pagination]);
  const list = useQuery({
    queryKey: ["requests", params],
    enabled: !signingOut && !sessionExpired,
    queryFn: () => apiFetch<RequestPage>(`/api/requests?${new URLSearchParams(Object.entries(params).map(([key, value]) => [key, String(value)]))}`),
    placeholderData: keepPreviousData,
  });

  const columns = useMemo<ColumnDef<ServiceRequest>[]>(() => [
    { accessorKey: "Id", header: "Request ID", cell: info => <button className="request-link" onClick={() => setSelected(info.getValue<string>())}>{info.getValue<string>()}</button> },
    { accessorKey: "Customer", header: "Customer" },
    { accessorKey: "ProviderName", header: "Provider", cell: info => info.getValue<string | null>() ?? <span className="muted">Unassigned</span> },
    { accessorKey: "Status", header: "Status", cell: info => <StatusBadge status={info.getValue<RequestStatus>()} /> },
    { accessorKey: "CreatedAt", header: "Created", cell: info => <span className="date-cell">{formatDate(info.getValue<string>())}</span> },
    { accessorKey: "UpdatedAt", header: "Updated", cell: info => <span className="date-cell">{formatDate(info.getValue<string>())}</span> },
  ], []);
  // TanStack Table exposes methods that the React compiler cannot safely memoize.
  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data: list.data?.Items ?? [], columns, getCoreRowModel: getCoreRowModel(),
    state: { sorting, pagination }, manualSorting: true, manualPagination: true,
    enableSortingRemoval: false, enableMultiSort: false, onSortingChange: updater => {
      setSorting(updater); setPagination(current => ({ ...current, pageIndex: 0 }));
    }, onPaginationChange: setPagination, pageCount: list.data?.TotalPages ?? 1,
  });

  return <section id="requests" className="panel requests-panel" aria-labelledby="requests-title">
    <div className="panel-heading"><div><p className="eyebrow">Operations queue</p><h2 id="requests-title">Service requests</h2></div>
      <span className="count-label">{list.data?.Total ?? "—"} requests</span></div>
    <div className="table-filters">
      <label className="search-field"><Icon name="search" /><span className="sr-only">Search requests</span>
        <input type="search" placeholder="Search ID, customer or provider" value={search} onChange={event => {
          setSearch(event.target.value); setPagination(current => ({ ...current, pageIndex: 0 }));
        }} /></label>
      <label className="select-field"><span className="sr-only">Filter by status</span>
        <select value={status} onChange={event => { setStatus(event.target.value as RequestStatus | "All"); setPagination(current => ({ ...current, pageIndex: 0 })); }}>
          <option value="All">All statuses</option>{statuses.map(item => <option key={item} value={item}>{item}</option>)}
        </select><Icon name="down" /></label>
    </div>
    {list.isError && <div className="inline-error" role="alert">{list.error.message} <button className="text-button" onClick={() => void list.refetch()}>Retry</button></div>}
    <div className="table-scroll" aria-busy={list.isFetching}>
      <table>
        <thead>{table.getHeaderGroups().map(group => <tr key={group.id}>{group.headers.map(header => {
          const sorted = header.column.getIsSorted();
          return <th key={header.id} scope="col" aria-sort={sorted === "asc" ? "ascending" : sorted === "desc" ? "descending" : "none"}>
            <button onClick={header.column.getToggleSortingHandler()} className="sort-button">{flexRender(header.column.columnDef.header, header.getContext())}<Icon name={sorted ? "down" : "sort"} className={sorted === "asc" ? "sort-icon ascending" : "sort-icon"} /></button>
          </th>;
        })}</tr>)}</thead>
        <tbody>{list.isPending ? <tr><td colSpan={6} className="table-state" role="status">Loading requests…</td></tr> :
          !list.data?.Items.length ? <tr><td colSpan={6} className="table-state">{list.isError ? "Requests could not be loaded." : "No matching requests. Try a different filter."}</td></tr> :
          table.getRowModel().rows.map(row => <tr key={row.id}>{row.getVisibleCells().map(cell => <td key={cell.id}>{flexRender(cell.column.columnDef.cell, cell.getContext())}</td>)}</tr>)}</tbody>
      </table>
    </div>
    <div className="pagination"><span>{list.data && list.data.Total > 0 ? `${(list.data.Page - 1) * list.data.PageSize + 1}–${Math.min(list.data.Page * list.data.PageSize, list.data.Total)} of ${list.data.Total}` : "0 results"}</span>
      <div className="page-controls"><button className="icon-button" aria-label="Previous page" disabled={!table.getCanPreviousPage() || list.isPlaceholderData} onClick={() => table.previousPage()}><Icon name="chevron" className="previous-icon" /></button>
        <span>Page {list.data?.Page ?? 1} of {list.data?.TotalPages ?? 1}</span>
        <button className="icon-button" aria-label="Next page" disabled={!table.getCanNextPage() || list.isPlaceholderData} onClick={() => table.nextPage()}><Icon name="chevron" /></button></div>
    </div>
    {selected && <RequestDialog key={selected} id={selected} onClose={() => setSelected(null)} />}
  </section>;
}
