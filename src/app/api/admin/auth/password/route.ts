import { eq } from "drizzle-orm";
import { NextRequest } from "next/server";
import { z } from "zod";
import { getDb } from "@/db/client";
import { adminUsers } from "@/db/schema";
import { fail, ok, parseBody } from "@/lib/api/response";
import { requireAdmin } from "@/lib/api/guard";
import { hashPassword, verifyPassword } from "@/lib/auth/password";

export const runtime = "nodejs";

const ChangePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(200),
  newPassword: z.string().min(10).max(200),
});

/** Self-service password change for the signed-in admin. */
export async function PATCH(request: NextRequest) {
  const guard = await requireAdmin(request);
  if ("response" in guard) return guard.response;

  const parsed = await parseBody(request, ChangePasswordSchema);
  if ("response" in parsed) return parsed.response;

  const db = await getDb();
  const user = await db.select().from(adminUsers).where(eq(adminUsers.id, guard.user.id)).get();
  if (!user || !(await verifyPassword(parsed.data.currentPassword, user.passwordHash))) {
    return fail("UNAUTHORIZED", "Current password is incorrect.");
  }
  await db
    .update(adminUsers)
    .set({
      passwordHash: await hashPassword(parsed.data.newPassword),
      updatedAt: new Date().toISOString(),
    })
    .where(eq(adminUsers.id, guard.user.id));
  return ok({ ok: true });
}
