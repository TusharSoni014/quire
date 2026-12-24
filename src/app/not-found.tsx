import Link from "next/link";

import { AuthShell } from "@/components/auth/auth-shell";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <AuthShell
      title="Nothing here"
      description="This page or document doesn't exist, or it hasn't been shared with the account you're using."
    >
      <Button asChild className="h-10 w-full">
        <Link href="/documents">Go to my documents</Link>
      </Button>
    </AuthShell>
  );
}
