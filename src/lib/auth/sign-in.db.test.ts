// Drives the real Auth.js route handlers (the same ones mounted at
// /api/auth/*) the way a browser would: fetch a CSRF token, post the
// credentials, then use the session cookie.
import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { handlers } from "@/auth";
import { db } from "@/lib/db/client";
import { hashPassword } from "./password";

const BASE = "http://localhost:3000/api/auth";
const SESSION_COOKIE = "authjs.session-token";
const PASSWORD = "correct horse battery staple";

let email: string;
let userId: string;

/** A tiny cookie jar: remembers Set-Cookie values between requests. */
function cookieJar() {
  const cookies = new Map<string, string>();
  return {
    get: (name: string) => cookies.get(name),
    header: () => [...cookies].map(([k, v]) => `${k}=${v}`).join("; "),
    store(response: Response) {
      for (const line of response.headers.getSetCookie()) {
        const [pair, ...attributes] = line.split(";");
        const [name, value] = pair.split("=");
        const expired = attributes.some((a) =>
          /^\s*expires=Thu, 01 Jan 1970/i.test(a),
        );
        if (expired || value === "") cookies.delete(name.trim());
        else cookies.set(name.trim(), value);
      }
    },
  };
}

type Jar = ReturnType<typeof cookieJar>;

async function get(path: string, jar: Jar) {
  const response = await handlers.GET(
    new NextRequest(`${BASE}/${path}`, { headers: { cookie: jar.header() } }),
  );
  jar.store(response);
  return response;
}

async function post(path: string, jar: Jar, fields: Record<string, string>) {
  const { csrfToken } = await (await get("csrf", jar)).json();
  const response = await handlers.POST(
    new NextRequest(`${BASE}/${path}`, {
      method: "POST",
      headers: {
        cookie: jar.header(),
        "content-type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({ ...fields, csrfToken, callbackUrl: "/" }),
    }),
  );
  jar.store(response);
  return response;
}

function signIn(jar: Jar, credentials: { email: string; password: string }) {
  return post("callback/credentials", jar, credentials);
}

async function currentSession(jar: Jar) {
  return (await get("session", jar)).json();
}

beforeEach(async () => {
  email = `user-${randomUUID()}@test.local`;
  const user = await db.user.create({
    data: {
      email,
      name: "Test User",
      passwordHash: await hashPassword(PASSWORD),
    },
  });
  userId = user.id;
});

afterAll(async () => {
  await db.$disconnect();
});

describe("credentials sign-in", () => {
  it("creates a database session and sets its token as the cookie", async () => {
    const jar = cookieJar();
    const response = await signIn(jar, { email, password: PASSWORD });

    expect(response.status).toBe(302);
    expect(response.headers.get("location")).not.toContain("error");

    const token = jar.get(SESSION_COOKIE);
    expect(token).toMatch(/^[0-9a-f]{64}$/); // a random token, not a JWT

    const row = await db.session.findUnique({ where: { sessionToken: token } });
    expect(row?.userId).toBe(userId);
    expect(row!.expires.getTime()).toBeGreaterThan(Date.now());
  });

  it("returns the signed-in user from the session, without the password hash", async () => {
    const jar = cookieJar();
    await signIn(jar, { email, password: PASSWORD });

    const session = await currentSession(jar);
    expect(session.user).toEqual({ id: userId, email, name: "Test User" });
    expect(JSON.stringify(session)).not.toContain("passwordHash");
  });

  it("accepts the email with different case and spacing", async () => {
    const jar = cookieJar();
    await signIn(jar, {
      email: `  ${email.toUpperCase()} `,
      password: PASSWORD,
    });
    expect((await currentSession(jar))?.user?.id).toBe(userId);
  });

  it("rejects a wrong password and creates no session", async () => {
    const jar = cookieJar();
    const response = await signIn(jar, { email, password: "wrong password" });

    expect(response.headers.get("location")).toContain(
      "error=CredentialsSignin",
    );
    expect(jar.get(SESSION_COOKIE)).toBeUndefined();
    expect(await db.session.count({ where: { userId } })).toBe(0);
  });

  it("rejects an unknown email", async () => {
    const jar = cookieJar();
    const response = await signIn(jar, {
      email: "nobody@test.local",
      password: PASSWORD,
    });
    expect(response.headers.get("location")).toContain(
      "error=CredentialsSignin",
    );
    expect(jar.get(SESSION_COOKIE)).toBeUndefined();
  });

  it("ignores a made-up session cookie", async () => {
    const jar = cookieJar();
    jar.store(
      new Response(null, {
        headers: { "set-cookie": `${SESSION_COOKIE}=${"0".repeat(64)}` },
      }),
    );
    expect(await currentSession(jar)).toBeNull();
  });
});

describe("sign-out", () => {
  it("deletes the session row so the old cookie stops working", async () => {
    const jar = cookieJar();
    await signIn(jar, { email, password: PASSWORD });
    const token = jar.get(SESSION_COOKIE)!;

    await post("signout", jar, {});

    expect(
      await db.session.findUnique({ where: { sessionToken: token } }),
    ).toBeNull();
    expect(jar.get(SESSION_COOKIE)).toBeUndefined();

    // Replaying the old cookie gets nothing.
    const replay = cookieJar();
    replay.store(
      new Response(null, {
        headers: { "set-cookie": `${SESSION_COOKIE}=${token}` },
      }),
    );
    expect(await currentSession(replay)).toBeNull();
  });
});
