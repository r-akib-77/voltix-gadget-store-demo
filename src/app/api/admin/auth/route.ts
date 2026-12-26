import { eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db/client";
import { adminUsers } from "@/db/schema";
import { fail, ok, parseBody } from "@/lib/api/response";
import { clearLoginAttempts, isRateLimited, recordLoginAttempt } from "@/lib/auth/rate-limit";
import { findAdminByEmail, verifyPassword } from "@/lib/auth/bootstrap";
import {
  SESSION_COOKIE,
  createSession,
  destroySession,
  getSessionUser,
  sessionCookie,
} from "@/lib/auth/session";

export const runtime = "nodejs";

const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1).max(200),
});

function clientIp(request: NextRequest): string {
  return (
    request.headers.get("cf-connecting-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "local"
  );
}

/** POST = sign in. Sets an HTTP-only session cookie. */
export async function POST(request: NextRequest) {
  const parsed = await parseBody(request, LoginSchema);
  if ("response" in parsed) return parsed.response;
  const { email, password } = parsed.data;

  const ip = clientIp(request);
  if (await isRateLimited(ip, email)) {
    return fail("RATE_LIMITED", "Too many attempts. Try again in 15 minutes.");
  }

  const user = await findAdminByEmail(email);
  const valid =
    user != null && user.isActive && (await verifyPassword(password, user.passwordHash));

  if (!valid) {
    await recordLoginAttempt(ip, email);
    return fail("UNAUTHORIZED", "Incorrect email or password.");
  }

  await clearLoginAttempts(ip, email);
  const db = await getDb();
  await db
    .update(adminUsers)
    .set({ lastLoginAt: new Date().toISOString() })
    .where(eq(adminUsers.id, user.id));

  const { token, expiresAt } = await createSession(user.id);
  const response = ok({ user: { id: user.id, email: user.email, name: user.name, role: user.role } });
  response.cookies.set(sessionCookie(token, expiresAt));
  return response;
}

/** GET = current session user. */
export async function GET() {
  const user = await getSessionUser();
  if (!user) return fail("UNAUTHORIZED", "Not signed in.");
  return ok({ user });
}

/** DELETE = sign out (clears cookie + server session). */
export async function DELETE() {
  await destroySession();
  const response = NextResponse.json({ data: { ok: true } });
  response.cookies.set({ name: SESSION_COOKIE, value: "", path: "/", maxAge: 0 });
  return response;
}
