import { NextRequest } from "next/server";
import { getDb, getEnv } from "@/db/client";
import { media } from "@/db/schema";
import { fail, ok, failStatus } from "@/lib/api/response";
import { requireAdmin } from "@/lib/api/guard";
import { getMediaStorage } from "@/lib/media/storage";
import {
  MAX_FILE_BYTES,
  MAX_REQUEST_BYTES,
  sanitizeOriginalName,
  validateImage,
} from "@/lib/media/validate";
import { listMedia } from "@/lib/media/repository";

export const runtime = "nodejs";

/** Reject early on Content-Length so we never buffer an oversized body. */
function contentLengthTooLarge(request: NextRequest, max: number): boolean {
  const header = request.headers.get("content-length");
  if (!header) return false;
  const size = Number(header);
  return Number.isFinite(size) && size > max;
}

export async function GET(request: NextRequest) {
  const guard = await requireAdmin(request);
  if ("response" in guard) return guard.response;

  const url = new URL(request.url);
  const page = Math.max(1, Number.parseInt(url.searchParams.get("page") ?? "1", 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(url.searchParams.get("limit") ?? "24", 10) || 24));
  const sortParam = url.searchParams.get("sort") ?? "newest";
  const sort = ["newest", "oldest", "largest", "name"].includes(sortParam)
    ? (sortParam as "newest" | "oldest" | "largest" | "name")
    : "newest";

  const db = await getDb();
  const { rows, total } = await listMedia(db, {
    search: url.searchParams.get("search")?.trim() || undefined,
    sort,
    limit,
    offset: (page - 1) * limit,
  });
  return ok({
    items: rows,
    pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
  });
}

export async function POST(request: NextRequest) {
  const guard = await requireAdmin(request);
  if ("response" in guard) return guard.response;

  // Total request cap (supports a single file or a small batch).
  if (contentLengthTooLarge(request, MAX_REQUEST_BYTES)) {
    return failStatus(413, "PAYLOAD_TOO_LARGE", "Upload request exceeds 10 MB.");
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return fail("BAD_REQUEST", "Expected multipart/form-data.");
  }

  const files = form.getAll("file").filter((entry): entry is File => entry instanceof File);
  if (files.length === 0) return fail("BAD_REQUEST", "No file provided (field name: file).");
  if (files.length > 5) return fail("BAD_REQUEST", "Upload at most 5 files per request.");

  let totalBytes = 0;
  for (const file of files) {
    if (file.size > MAX_FILE_BYTES) {
      return failStatus(413, "PAYLOAD_TOO_LARGE", `"${sanitizeOriginalName(file.name)}" exceeds the 5 MB limit.`);
    }
    totalBytes += file.size;
  }
  if (totalBytes > MAX_REQUEST_BYTES) {
    return failStatus(413, "PAYLOAD_TOO_LARGE", "Combined upload exceeds 10 MB.");
  }

  const env = await getEnv();
  const storage = getMediaStorage(env.UPLOADS);
  const db = await getDb();
  const altField = typeof form.get("alt") === "string" ? String(form.get("alt")).slice(0, 300) : "";
  const created: Array<{ id: string; path: string; originalName: string; mime: string; size: number }> = [];

  for (const file of files) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const result = validateImage(file, bytes);
    if (!result.ok) {
      const status = result.code === "PAYLOAD_TOO_LARGE" ? 413 : 415;
      return failStatus(status, result.code === "BAD_REQUEST" ? "BAD_REQUEST" : result.code, result.message);
    }

    const id = crypto.randomUUID();
    const storageKey = `${id}${result.ext}`;
    await storage.put(storageKey, bytes.buffer as ArrayBuffer, result.mime);

    const originalName = sanitizeOriginalName(file.name);
    await db.insert(media).values({
      id,
      path: `/uploads/${storageKey}`,
      storageKey,
      originalName,
      mime: result.mime,
      size: file.size,
      width: result.width,
      height: result.height,
      alt: altField,
      uploadedBy: guard.user.id,
    });
    created.push({ id, path: `/uploads/${storageKey}`, originalName, mime: result.mime, size: file.size });
  }

  return ok({ items: created, storage: storage.kind }, { status: 201 });
}
