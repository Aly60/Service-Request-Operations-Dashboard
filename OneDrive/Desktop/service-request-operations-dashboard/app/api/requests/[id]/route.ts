import { errorResponse, json } from "../../../../lib/api";
import { authorizeApiRequest } from "../../../../lib/auth/dal";
import { operationsStore } from "../../../../lib/store";

export const runtime = "nodejs";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await authorizeApiRequest(request, "requests:read");
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const item = operationsStore.detail(id);
  return item ? json(item) : errorResponse("Request not found.", 404);
}
