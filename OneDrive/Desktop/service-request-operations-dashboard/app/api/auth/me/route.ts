import { json } from "../../../../lib/api";
import { authenticateApiRequest } from "../../../../lib/auth/dal";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const auth = await authenticateApiRequest(request);
  if (!auth.ok) return auth.response;
  return json({ User: auth.session.User, ExpiresAt: auth.session.ExpiresAt });
}
