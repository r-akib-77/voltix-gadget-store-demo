import path from "node:path";
import { NextRequest } from "next/server";
import { getDb, getEnv } from "@/db/client";
import { getMediaByStorageKey } from "@/lib/media/repository";
import { getMediaStorage } from "@/lib/media/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Serve uploaded media from `[key]` with strict headers.
 *
 * Security:
 * - only a single flat basename is accepted (no slashes, no `..`);
 * - the D1 media record is the source of truth for Content-Type (never sniffed
 *   from the request, never taken from disk);
 * - unknown keys 404, so arbitrary filesystem paths can never be reached.
 */
export async function GET(_request: NextRequest, context: { params: Promise<{ key: string }> }) {
  const { key: rawKey } = await context.params;
  const key = path.basename(rawKey);
  if (!key || key !== rawKey || key.includes("..") || key.includes("/") || key.includes("\\")) {
    return new Response("Not found", { status: 404 });
  }

  const db = await getDb();
  const record = await getMediaByStorageKey(db, key);
  if (!record) return new Response("Not found", { status: 404 });

  const env = await getEnv();
  const storage = getMediaStorage(env.UPLOADS);
  const object = await storage.get(record.storageKey);
  if (!object) return new Response("Not found", { status: 404 });

  return new Response(object.body, {
    status: 200,
    headers: {
      "Content-Type": record.mime,
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition": "inline",
      "Cache-Control": "public, max-age=31536000, immutable",
      "Content-Length": String(object.body.byteLength),
    },
  });
}
