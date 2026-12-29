import { errorResponse, json } from "../../../../lib/api";
import { authorizeApiRequest } from "../../../../lib/auth/dal";
import { operationsStore } from "../../../../lib/store";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const auth = await authorizeApiRequest(request, "operations:stream");
  if (!auth.ok) return auth.response;

  const raw = new URL(request.url).searchParams.get("after");
  const after = Number(raw);
  if (raw === null || !Number.isSafeInteger(after) || after < 0) return errorResponse("A nonnegative cursor is required.", 400);
  return json(operationsStore.events(after));
}
