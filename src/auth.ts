import "server-only";
import { randomBytes } from "node:crypto";
import { PrismaAdapter } from "@auth/prisma-adapter";
import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { verifyPassword } from "@/lib/auth/password";
import { LIMITS, clientAddress, rateLimiter } from "@/lib/auth/rate-limit";
import { loginSchema } from "@/lib/auth/schemas";
import { db } from "@/lib/db/client";
import { findUserForSignIn } from "@/lib/db/users";

const SESSION_MAX_AGE = 30 * 24 * 60 * 60; // 30 days, in seconds

const adapter = PrismaAdapter(
  db as unknown as Parameters<typeof PrismaAdapter>[0],
);

/** Too many failed logins; the action says so. */
class RateLimitedError extends CredentialsSignin {
  code = "rate_limited";
}

/**
 * Database sessions with email + password sign-in.
 *
 * Auth.js refuses `session: { strategy: "database" }` when the only provider
 * is Credentials, because its credentials callback always builds the session
 * cookie by calling `jwt.encode`. So:
 *
 * - We leave `strategy` unset. With an adapter configured, Auth.js defaults
 *   to "database": every request looks the cookie up in the sessions table,
 *   and sign-out deletes the row.
 * - We override `jwt.encode`, which the credentials callback calls right
 *   after a successful sign-in, to create a session row and return its random
 *   token. That token becomes the cookie value. No JWT is ever issued.
 */
export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter,
  session: { maxAge: SESSION_MAX_AGE },
  providers: [
    Credentials({
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(raw, request) {
        const parsed = loginSchema.safeParse(raw);
        if (!parsed.success) return null;

        const { email } = parsed.data;
        const address = clientAddress(request.headers);
        const pairKey = `login:${email}|${address}`;
        const addressKey = `login-address:${address}`;
        const emailKey = `login-email:${email}`;
        const allowed = rateLimiter.take([
          [pairKey, LIMITS.loginPair],
          [emailKey, LIMITS.loginEmail],
          [addressKey, LIMITS.loginAddress],
        ]);
        if (!allowed) throw new RateLimitedError();

        const user = await findUserForSignIn(parsed.data.email);
        const valid = await verifyPassword(
          parsed.data.password,
          user?.passwordHash ?? null,
        );
        if (!user || !valid) return null;

        // Only failures count against the limits.
        rateLimiter.reset(pairKey);
        rateLimiter.reset(emailKey);
        rateLimiter.refund(addressKey);

        return { id: user.id, email: user.email, name: user.name };
      },
    }),
  ],
  jwt: {
    async encode({ token }) {
      const userId = token?.sub;
      if (!userId) throw new Error("Cannot create a session without a user");

      const session = await adapter.createSession!({
        sessionToken: randomBytes(32).toString("hex"),
        userId,
        expires: new Date(Date.now() + SESSION_MAX_AGE * 1000),
      });
      return session.sessionToken;
    },
    // Never called with database sessions; refuse anything that looks like
    // a JWT rather than silently accepting it.
    async decode() {
      return null;
    },
  },
  callbacks: {
    // Expose only what the app needs. The user's ID is what the data-access
    // layer takes; the password hash never leaves the server.
    session({ session, user }) {
      return {
        expires: session.expires,
        user: { id: user.id, email: user.email, name: user.name },
      };
    },
  },
});
