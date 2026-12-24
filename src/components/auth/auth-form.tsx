"use client";

import { useMutation } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signIn } from "next-auth/react";
import { useState } from "react";

import { AuthShell } from "@/components/auth/auth-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, errorMessage } from "@/lib/api";

type Mode = "login" | "signup";

/** What the page is showing. "checkEmail" always knows which address it is about. */
type View = { name: "form" } | { name: "checkEmail"; email: string; reason: "signedUp" | "unverified" };

type Outcome = "signedIn" | { checkEmail: View & { name: "checkEmail" } };

const COPY = {
  login: {
    title: "Sign in to Quire",
    submit: "Sign in",
    pending: "Signing in…",
    switchText: "New to Quire?",
    switchLink: "Create an account",
    switchTo: "/signup",
  },
  signup: {
    title: "Create your account",
    submit: "Create account",
    pending: "Creating account…",
    switchText: "Already have an account?",
    switchLink: "Sign in",
    switchTo: "/login",
  },
} as const;

export function AuthForm({
  mode,
  next,
  isGoogleEnabled,
  notice,
}: {
  mode: Mode;
  next: string;
  isGoogleEnabled: boolean;
  notice?: string;
}) {
  const router = useRouter();
  const [view, setView] = useState<View>({ name: "form" });
  const copy = COPY[mode];

  const submit = useMutation({
    mutationFn: async (form: FormData): Promise<Outcome> => {
      const email = String(form.get("email")).trim();
      const password = String(form.get("password"));

      if (mode === "signup") {
        await api.register({ name: String(form.get("name")), email, password });
        return { checkEmail: { name: "checkEmail", email, reason: "signedUp" } };
      }

      const result = await signIn("credentials", { email, password, redirect: false });
      if (result?.ok && !result.error) return "signedIn";
      if (result?.error === "EmailNotVerified") {
        return { checkEmail: { name: "checkEmail", email, reason: "unverified" } };
      }
      throw new Error(
        result?.error === "CredentialsSignin"
          ? "That email and password don't match."
          : "We couldn't sign you in. Try again.",
      );
    },
    onSuccess: (outcome) => {
      if (outcome === "signedIn") {
        router.replace(next);
        router.refresh();
      } else {
        setView(outcome.checkEmail);
      }
    },
  });

  if (view.name === "checkEmail") {
    return <CheckEmail email={view.email} reason={view.reason} onBack={() => setView({ name: "form" })} />;
  }

  const query = next === "/documents" ? "" : `?next=${encodeURIComponent(next)}`;
  // Stay busy after a successful sign-in, until the next page takes over.
  const isBusy = submit.isPending || submit.data === "signedIn";
  const problem = submit.error ? errorMessage(submit.error) : notice;

  return (
    <AuthShell
      title={copy.title}
      footer={
        <>
          {copy.switchText}{" "}
          <Link
            href={`${copy.switchTo}${query}`}
            className="font-medium text-primary underline-offset-4 hover:underline"
          >
            {copy.switchLink}
          </Link>
        </>
      }
    >
      {isGoogleEnabled ? (
        <>
          <Button
            variant="outline"
            className="h-10 w-full"
            disabled={isBusy}
            onClick={() => signIn("google", { callbackUrl: next })}
          >
            <GoogleIcon /> Continue with Google
          </Button>
          <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground">
            <span className="h-px flex-1 bg-border" /> or use email <span className="h-px flex-1 bg-border" />
          </div>
        </>
      ) : null}

      <form method="post"
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          submit.mutate(new FormData(event.currentTarget));
        }}
      >
        {mode === "signup" ? (
          <Field label="Name" name="name" autoComplete="name" maxLength={80} />
        ) : null}
        <Field label="Email" name="email" type="email" autoComplete="email" />
        <Field
          label="Password"
          name="password"
          type="password"
          autoComplete={mode === "signup" ? "new-password" : "current-password"}
          minLength={mode === "signup" ? 8 : undefined}
          maxLength={72}
          hint={mode === "signup" ? "At least 8 characters." : undefined}
        />
        {problem ? (
          <p role="alert" className="text-sm text-destructive">
            {problem}
          </p>
        ) : null}
        <Button type="submit" className="h-10 w-full" disabled={isBusy}>
          {isBusy ? copy.pending : copy.submit}
        </Button>
      </form>
    </AuthShell>
  );
}

function CheckEmail({
  email,
  reason,
  onBack,
}: {
  email: string;
  reason: "signedUp" | "unverified";
  onBack: () => void;
}) {
  const resend = useMutation({ mutationFn: () => api.resendVerification(email) });

  return (
    <AuthShell
      title={reason === "signedUp" ? "Check your email" : "Confirm your email first"}
      description={
        <>
          {reason === "signedUp" ? "We sent a confirmation link to " : "This account is waiting for you to open the link we sent to "}
          <span className="font-medium text-foreground">{email}</span>. It works for 24 hours.
        </>
      }
    >
      <div className="grid gap-3">
        <Button
          variant="outline"
          className="h-10 w-full"
          disabled={resend.isPending}
          onClick={() => resend.mutate()}
        >
          {resend.isPending ? "Sending…" : "Send a new link"}
        </Button>
        <Button variant="ghost" className="h-10 w-full" onClick={onBack}>
          Back
        </Button>
        <p aria-live="polite" className="text-center text-sm text-muted-foreground empty:hidden">
          {resend.isSuccess ? "New link sent." : null}
          {resend.isError ? <span className="text-destructive">{errorMessage(resend.error)}</span> : null}
        </p>
      </div>
    </AuthShell>
  );
}

function Field({
  label,
  name,
  hint,
  ...props
}: { label: string; name: string; hint?: string } & React.ComponentProps<typeof Input>) {
  const hintId = hint ? `${name}-hint` : undefined;
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={name}>{label}</Label>
      <Input id={name} name={name} required aria-describedby={hintId} className="h-10" {...props} />
      {hint ? (
        <p id={hintId} className="text-xs text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4">
      <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5a5.500 5.500 0 0 1-2.400 3.600v3h3.900c2.200-2.100 3.500-5.100 3.500-8.800Z" />
      <path fill="#34A853" d="M12 24c3.200 0 6-1.100 8-2.900l-3.900-3c-1.100.7-2.500 1.200-4.100 1.200-3.100 0-5.800-2.100-6.700-5H1.300v3.100A12 12 0 0 0 12 24Z" />
      <path fill="#FBBC05" d="M5.300 14.300a7.200 7.200 0 0 1 0-4.600V6.600H1.300a12 12 0 0 0 0 10.800l4-3.100Z" />
      <path fill="#EA4335" d="M12 4.800c1.800 0 3.300.6 4.600 1.800L20 3.200A12 12 0 0 0 1.300 6.600l4 3.100c.9-2.900 3.600-4.900 6.700-4.900Z" />
    </svg>
  );
}
