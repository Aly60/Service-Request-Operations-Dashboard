import { errorResponse, json } from "../../../../../lib/api";
import { verifyCsrf } from "../../../../../lib/auth/csrf";
import { authorizeApiRequest } from "../../../../../lib/auth/dal";
import { operationsStore } from "../../../../../lib/store";

export const runtime = "nodejs";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const csrfError = verifyCsrf(request);
  if (csrfError) return csrfError;

  const auth = await authorizeApiRequest(request, "requests:cancel");
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const result = operationsStore.cancel(id);
  if (result.result === "missing") return errorResponse("Request not found.", 404);
  if (result.result === "conflict") return errorResponse("Only pending requests can be cancelled. Refresh and try again.", 409);
  return json(result.request);
}
