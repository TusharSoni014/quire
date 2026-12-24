import "server-only";

import { PrismaAdapter } from "@next-auth/prisma-adapter";
import { compare } from "bcryptjs";
import type { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import GoogleProvider, { type GoogleProfile } from "next-auth/providers/google";

import { db } from "@/lib/db";
import { credentialsSchema } from "@/lib/validation";

export const isGoogleEnabled = Boolean(
  process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET,
);

// Compared against when the email is unknown, so both paths take as long.
const DUMMY_HASH = "$2b$12$C6UzMDM.H6dfI/f/IKcEeO7ZBpQ5yC1u1n0pQm5t9n3yQ1rX8QF9W";

export const authOptions: NextAuthOptions = {
  // The adapter is typed for the classic client; the generated one has the same methods.
  adapter: PrismaAdapter(db as never),
  session: { strategy: "jwt" },
  pages: { signIn: "/login", error: "/login" },
  providers: [
    ...(isGoogleEnabled
      ? [
          GoogleProvider({
            clientId: process.env.GOOGLE_CLIENT_ID!,
            clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
            profile(profile: GoogleProfile) {
              return {
                id: profile.sub,
                name: profile.name,
                email: profile.email.toLowerCase(),
                image: profile.picture,
              };
            },
          }),
        ]
      : []),
    CredentialsProvider({
      name: "Email",
      credentials: { email: { type: "email" }, password: { type: "password" } },
      async authorize(input) {
        const parsed = credentialsSchema.safeParse(input);
        if (!parsed.success) return null;

        const user = await db.user.findUnique({ where: { email: parsed.data.email } });
        const matches = await compare(parsed.data.password, user?.passwordHash ?? DUMMY_HASH);
        if (!user?.passwordHash || !matches) return null;
        if (!user.emailVerified) throw new Error("EmailNotVerified");

        return { id: user.id, name: user.name, email: user.email, image: user.image };
      },
    }),
  ],
  callbacks: {
    async signIn({ account, profile }) {
      if (account?.provider !== "google") return true;

      const google = profile as GoogleProfile | undefined;
      if (!google?.email || !google.email_verified) return false;

      // Someone may have signed up with this address and never confirmed it.
      // Google has just proved who owns it, so the unconfirmed row gives way.
      // It cannot hold documents, because signing in needs a confirmed email.
      await db.user.deleteMany({
        where: {
          email: google.email.toLowerCase(),
          emailVerified: null,
          passwordHash: { not: null },
          accounts: { none: {} },
        },
      });
      return true;
    },
    jwt({ token, user }) {
      if (user) token.sub = user.id;
      return token;
    },
    session({ session, token }) {
      if (session.user && token.sub) session.user.id = token.sub;
      return session;
    },
  },
  events: {
    async linkAccount({ user }) {
      await db.user.update({ where: { id: user.id }, data: { emailVerified: new Date() } });
    },
  },
};
