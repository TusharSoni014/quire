import type { Metadata } from "next";

import { VerifyEmail } from "@/components/auth/verify-email";

// The link holds a one-time token, so it must not leak through the Referer header.
export const metadata: Metadata = { title: "Confirm your email", referrer: "no-referrer" };

export default async function VerifyPage({ searchParams }: PageProps<"/verify">) {
  const { token } = await searchParams;
  return <VerifyEmail token={typeof token === "string" ? token : ""} />;
}
