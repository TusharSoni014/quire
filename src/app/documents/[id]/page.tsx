import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { DocumentScreen } from "@/components/editor/document-screen";
import { requireAccess } from "@/lib/documents";
import { ApiError } from "@/lib/http";
import { getCurrentUser, getSessionUserId } from "@/lib/session";

export const metadata: Metadata = { title: "Document" };

export default async function DocumentPage({ params }: PageProps<"/documents/[id]">) {
  const { id } = await params;
  const signIn = `/login?next=${encodeURIComponent(`/documents/${id}`)}`;
  const userId = await getSessionUserId();
  if (!userId) redirect(signIn);

  const [user, isMissing] = await Promise.all([
    getCurrentUser(),
    requireAccess(id, userId, "read").then(
      () => false,
      (error) => {
        if (error instanceof ApiError && error.status === 404) return true;
        throw error;
      },
    ),
  ]);
  if (!user) redirect(signIn);
  if (isMissing) notFound();

  // The text itself is fetched in the browser. A copy rendered here could be
  // replayed from the router's cache on Back, with an outdated version number.
  return <DocumentScreen key={id} documentId={id} user={user} />;
}
