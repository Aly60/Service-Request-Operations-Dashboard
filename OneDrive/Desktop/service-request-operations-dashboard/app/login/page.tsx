import { redirect } from "next/navigation";
import { LoginForm } from "../../components/LoginForm";
import { getCurrentSession } from "../../lib/auth/dal";

export const dynamic = "force-dynamic";

function resolveSafeNext(nextParam: string | undefined): string {
  if (!nextParam || !nextParam.startsWith("/") || nextParam.startsWith("//")) {
    return "/";
  }
  return nextParam;
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ reason?: string; next?: string }>;
}) {
  const params = await searchParams;
  const nextPath = resolveSafeNext(params.next);
  const session = await getCurrentSession();
  if (session.ok && params.reason !== "expired") {
    redirect(nextPath);
  }

  return <LoginForm reason={params.reason} nextPath={nextPath} />;
}
