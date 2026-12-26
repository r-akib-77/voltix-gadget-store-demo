import { desc, eq, like, or, sql, type SQL } from "drizzle-orm";
import type { AppDb } from "@/db/client";
import { activityLog, media } from "@/db/schema";

export type MediaRow = typeof media.$inferSelect;

export interface AdminMediaFilters {
  search?: string;
  sort?: "newest" | "oldest" | "largest" | "name";
  limit: number;
  offset: number;
}

export async function listMedia(db: AppDb, filters: AdminMediaFilters) {
  let where: SQL | undefined;
  if (filters.search) {
    const needle = `%${filters.search.toLowerCase()}%`;
    where = or(like(sql`lower(${media.originalName})`, needle), like(sql`lower(${media.alt})`, needle));
  }
  const order = {
    newest: desc(media.createdAt),
    oldest: media.createdAt,
    largest: desc(media.size),
    name: media.originalName,
  }[filters.sort ?? "newest"];

  const [rows, total] = await Promise.all([
    db.select().from(media).where(where).orderBy(order).limit(filters.limit).offset(filters.offset),
    db.select({ count: sql<number>`count(*)` }).from(media).where(where).get(),
  ]);
  return { rows, total: total?.count ?? 0 };
}

export async function getMediaById(db: AppDb, id: string): Promise<MediaRow | null> {
  return (await db.select().from(media).where(eq(media.id, id)).get()) ?? null;
}

export async function getMediaByStorageKey(db: AppDb, key: string): Promise<MediaRow | null> {
  return (await db.select().from(media).where(eq(media.storageKey, key)).get()) ?? null;
}

export async function logActivity(
  db: AppDb,
  entry: { actorId?: string | null; actorEmail?: string | null; action: string; entity: string; entityId?: string | null; summary?: string }
): Promise<void> {
  await db.insert(activityLog).values({
    actorId: entry.actorId ?? null,
    actorEmail: entry.actorEmail ?? null,
    action: entry.action,
    entity: entry.entity,
    entityId: entry.entityId ?? null,
    summary: entry.summary ?? "",
  });
}

export async function listRecentActivity(db: AppDb, limit = 10) {
  return db.select().from(activityLog).orderBy(desc(activityLog.id)).limit(limit);
}
