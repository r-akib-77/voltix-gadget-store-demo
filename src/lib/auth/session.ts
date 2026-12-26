import { and, eq, gt } from "drizzle-orm";
import { cookies } from "next/headers";
import { adminUsers, sessions } from "@/db/schema";
import { getDb } from "@/db/client";
import { randomToken, sha256Hex } from "@/lib/auth/password";

export const SESSION_COOKIE = "voltix_admin_session";
const SESSION_TTL_MS = 1000 * 60 * 60 * 8;

export type AdminRole = "admin" | "editor";

export interface AdminUser {
  id: string;
  email: string;
  name: string;
  role: AdminRole;
}

export async function createSession(userId: string): Promise<{ token: string; expiresAt: Date }> {
  const db = await getDb();
  const token = randomToken(32);
  const id = await sha256Hex(token);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  await db.insert(sessions).values({ id, userId, expiresAt: expiresAt.toISOString() });
  return { token, expiresAt };
}

export async function getSessionUser(): Promise<AdminUser | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const db = await getDb();
  const id = await sha256Hex(token);
  const row = await db
    .select({
      id: adminUsers.id,
      email: adminUsers.email,
      name: adminUsers.name,
      role: adminUsers.role,
      isActive: adminUsers.isActive,
    })
    .from(sessions)
    .innerJoin(adminUsers, eq(adminUsers.id, sessions.userId))
    .where(and(eq(sessions.id, id), gt(sessions.expiresAt, new Date().toISOString())))
    .get();
  if (!row || !row.isActive) return null;
  return { id: row.id, email: row.email, name: row.name, role: row.role as AdminRole };
}

export async function destroySession(): Promise<void> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return;
  const db = await getDb();
  await db.delete(sessions).where(eq(sessions.id, await sha256Hex(token)));
}

export function sessionCookie(token: string, expiresAt: Date) {
  return {
    name: SESSION_COOKIE,
    value: token,
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  };
}

export const SESSION_MAX_AGE = SESSION_TTL_MS / 1000;
