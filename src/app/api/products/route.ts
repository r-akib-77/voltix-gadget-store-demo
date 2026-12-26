import { ok } from "@/lib/api/response";
import { getDb } from "@/db/client";
import { listStorefrontProducts } from "@/lib/products/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Public catalogue read used by client islands (search, cart, wishlist). */
export async function GET() {
  const db = await getDb();
  const items = await listStorefrontProducts(db);
  return ok({ items }, { headers: { "Cache-Control": "no-store" } });
}
