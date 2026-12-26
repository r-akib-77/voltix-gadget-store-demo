import { eq, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { adminUsers } from "@/db/schema";
import { hashPassword, verifyPassword } from "@/lib/auth/password";

/**
 * Repeatable bootstrap: creates the initial admin account if no admin exists.
 * Credentials come from `ADMIN_BOOTSTRAP_EMAIL` / `ADMIN_BOOTSTRAP_PASSWORD`;
 * the password is required on first run and never logged.
 */
export async function ensureBootstrapAdmin(): Promise<{ created: boolean; email: string } | null> {
  const db = await getDb();
  const existing = await db.select({ count: sql<number>`count(*)` }).from(adminUsers).get();
  if ((existing?.count ?? 0) > 0) return null;

  const email = (process.env.ADMIN_BOOTSTRAP_EMAIL ?? "admin@voltix.local").toLowerCase();
  const password = process.env.ADMIN_BOOTSTRAP_PASSWORD;
  if (!password || password.length < 10) {
    throw new Error(
      "Set ADMIN_BOOTSTRAP_PASSWORD (min 10 chars) to create the first admin account."
    );
  }
  const id = crypto.randomUUID();
  await db.insert(adminUsers).values({
    id,
    email,
    name: "Store Admin",
    passwordHash: await hashPassword(password),
    role: "admin",
    isActive: true,
  });
  return { created: true, email };
}

export async function findAdminByEmail(email: string) {
  const db = await getDb();
  return db.select().from(adminUsers).where(eq(adminUsers.email, email.toLowerCase())).get();
}

export { verifyPassword };
