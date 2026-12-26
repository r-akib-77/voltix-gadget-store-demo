import { eq } from "drizzle-orm";
import { NextRequest } from "next/server";
import { z } from "zod";
import { getDb, getEnv } from "@/db/client";
import { media } from "@/db/schema";
import { fail, ok, parseBody } from "@/lib/api/response";
import { requireAdmin } from "@/lib/api/guard";
import { getMediaById } from "@/lib/media/repository";
import { getMediaStorage } from "@/lib/media/storage";

export const runtime = "nodejs";

interface RouteContext {
  params: Promise<{ id: string }>;
}

const UpdateMediaSchema = z.object({
  alt: z.string().max(300),
});

/** Update display metadata (alt text). */
export async function PATCH(request: NextRequest, context: RouteContext) {
  const guard = await requireAdmin(request);
  if ("response" in guard) return guard.response;
  const { id } = await context.params;

  const parsed = await parseBody(request, UpdateMediaSchema);
  if ("response" in parsed) return parsed.response;

  const db = await getDb();
  const existing = await getMediaById(db, id);
  if (!existing) return fail("NOT_FOUND", "Media not found.");

  await db.update(media).set({ alt: parsed.data.alt }).where(eq(media.id, id));
  return ok({ id });
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  const guard = await requireAdmin(request, { roles: ["admin"] });
  if ("response" in guard) return guard.response;
  const { id } = await context.params;

  const db = await getDb();
  const existing = await getMediaById(db, id);
  if (!existing) return fail("NOT_FOUND", "Media not found.");

  const env = await getEnv();
  const storage = getMediaStorage(env.UPLOADS);
  await storage.delete(existing.storageKey);
  await db.delete(media).where(eq(media.id, id));
  return ok({ id });
}
