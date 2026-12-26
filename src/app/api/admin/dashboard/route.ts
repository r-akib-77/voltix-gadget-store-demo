import { NextRequest } from "next/server";
import { ok } from "@/lib/api/response";
import { requireAdmin } from "@/lib/api/guard";
import { getDb } from "@/db/client";
import { getAdminStats } from "@/lib/products/repository";
import { listRecentActivity } from "@/lib/media/repository";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const guard = await requireAdmin(request);
  if ("response" in guard) return guard.response;

  const db = await getDb();
  const [stats, recent] = await Promise.all([getAdminStats(db), listRecentActivity(db, 10)]);
  return ok({ stats, recent });
}
