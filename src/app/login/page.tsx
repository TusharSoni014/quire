import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AuthForm } from "@/components/auth/auth-form";
import { isGoogleEnabled } from "@/lib/auth";
import { safeNextPath } from "@/lib/format";
import { getCurrentUser } from "@/lib/session";

export const metadata: Metadata = { title: "Sign in" };

const NOTICES: Record<string, string> = {
  OAuthAccountNotLinked: "This email already has a password. Sign in with your email and password.",
  AccessDenied: "Google hasn't confirmed that email address, so we can't use it.",
};

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const query = await searchParams;
  const next = safeNextPath(query.next ?? query.callbackUrl);
  if (await getCurrentUser()) redirect(next);

  const error = typeof query.error === "string" ? query.error : null;
  return (
    <AuthForm
      mode="login"
      next={next}
      isGoogleEnabled={isGoogleEnabled}
      notice={error ? (NOTICES[error] ?? "Google sign-in didn't finish. Try again.") : undefined}
    />
  );
}
