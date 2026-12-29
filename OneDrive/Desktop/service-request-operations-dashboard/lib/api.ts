import { sortFields, statuses, type ListParams, type RequestStatus, type SortField } from "./domain";

export function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

export function errorResponse(Message: string, status: number) {
  return json({ Message }, status);
}

export function parseListParams(url: URL): ListParams | null {
  const query = url.searchParams;
  const status = query.get("status") ?? "All";
  const sort = query.get("sort") ?? "CreatedAt";
  const direction = query.get("direction") ?? "desc";
  const page = Number(query.get("page") ?? "1");
  const pageSize = Number(query.get("pageSize") ?? "8");
  if ((status !== "All" && !statuses.includes(status as RequestStatus)) ||
      !sortFields.includes(sort as SortField) || (direction !== "asc" && direction !== "desc") ||
      !Number.isSafeInteger(page) || page < 1 || !Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > 50) return null;
  return { search: query.get("search") ?? "", status: status as ListParams["status"], sort: sort as SortField, direction, page, pageSize };
}
