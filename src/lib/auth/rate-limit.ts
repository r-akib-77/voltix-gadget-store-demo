import { and, eq, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { loginAttempts } from "@/db/schema";

const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 10;

export async function isRateLimited(ip: string, email: string): Promise<boolean> {
  const db = await getDb();
  const cutoff = Date.now() - WINDOW_MS;
  const attempts = await db
    .select({ count: sql<number>`count(*)` })
    .from(loginAttempts)
    .where(
      and(
        eq(loginAttempts.ip, ip),
        eq(loginAttempts.email, email),
        sql`${loginAttempts.attemptedAt} > ${cutoff}`
      )
    )
    .get();
  return (attempts?.count ?? 0) >= MAX_ATTEMPTS;
}

export async function recordLoginAttempt(ip: string, email: string): Promise<void> {
  const db = await getDb();
  await db.insert(loginAttempts).values({ ip, email, attemptedAt: Date.now() });
}

export async function clearLoginAttempts(ip: string, email: string): Promise<void> {
  const db = await getDb();
  await db.delete(loginAttempts).where(and(eq(loginAttempts.ip, ip), eq(loginAttempts.email, email)));
}
