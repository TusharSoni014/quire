import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { DocumentsHome } from "@/components/documents/documents-home";
import type { DocumentList } from "@/lib/api";
import { listDocuments } from "@/lib/documents";
import { getCurrentUser, getSessionUserId } from "@/lib/session";

export const metadata: Metadata = { title: "Documents" };

export default async function DocumentsPage() {
  const userId = await getSessionUserId();
  if (!userId) redirect("/login");
  const [user, list] = await Promise.all([getCurrentUser(), listDocuments(userId)]);
  if (!user) redirect("/login");

  // Same shape as GET /api/documents, where dates arrive as strings.
  const documents = JSON.parse(JSON.stringify(list)) as DocumentList;
  return <DocumentsHome user={user} initialDocuments={documents} />;
}
