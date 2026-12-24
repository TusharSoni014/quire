"use client";

import { useMutation } from "@tanstack/react-query";
import Link from "next/link";

import { AuthShell } from "@/components/auth/auth-shell";
import { Button } from "@/components/ui/button";
import { api, errorMessage } from "@/lib/api";

/**
 * Confirms on a button press, not on page load. Mail scanners open links to
 * check them, and would otherwise use up the token before the person does.
 */
export function VerifyEmail({ token }: { token: string }) {
  const verify = useMutation({ mutationFn: () => api.verifyEmail(token) });

  if (verify.isSuccess) {
    return (
      <AuthShell title="Email confirmed" description={`${verify.data.email} is ready to use.`}>
        <Button asChild className="h-10 w-full">
          <Link href="/login">Sign in</Link>
        </Button>
      </AuthShell>
    );
  }

  if (verify.isError) {
    return (
      <AuthShell
        title="That link didn't work"
        description={`${errorMessage(verify.error)} Sign in with your email and password to get a new one.`}
      >
        <Button asChild className="h-10 w-full">
          <Link href="/login">Go to sign in</Link>
        </Button>
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Confirm your email" description="One click and your account is ready.">
      <Button className="h-10 w-full" disabled={verify.isPending} onClick={() => verify.mutate()}>
        {verify.isPending ? "Confirming…" : "Confirm email"}
      </Button>
    </AuthShell>
  );
}
