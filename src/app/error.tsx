"use client";

import { useEffect } from "react";

import { AuthShell } from "@/components/auth/auth-shell";
import { Button } from "@/components/ui/button";

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <AuthShell
      title="This page didn't load"
      description="Something broke on our side. Anything you were writing is still kept in this browser."
    >
      <Button className="h-10 w-full" onClick={() => retry()}>
        Try again
      </Button>
    </AuthShell>
  );
}
