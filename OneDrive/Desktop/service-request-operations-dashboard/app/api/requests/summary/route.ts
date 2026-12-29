import { json } from "../../../../lib/api";
import { authorizeApiRequest } from "../../../../lib/auth/dal";
import { operationsStore } from "../../../../lib/store";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const auth = await authorizeApiRequest(request, "requests:read");
  if (!auth.ok) return auth.response;

  return json(operationsStore.snapshot().Counts);
}
