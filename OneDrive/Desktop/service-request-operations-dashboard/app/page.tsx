import { Dashboard } from "../components/Dashboard";
import { requireSession } from "../lib/auth/dal";

export const dynamic = "force-dynamic";

export default async function Home() {
  const session = await requireSession();
  return <Dashboard initialUser={session.User} initialExpiresAt={session.ExpiresAt} />;
}
