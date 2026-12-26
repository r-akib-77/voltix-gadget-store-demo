import { eq } from "drizzle-orm";
import { NextRequest } from "next/server";
import { getDb } from "@/db/client";
import { products } from "@/db/schema";
import { fail, ok, parseBody, parsePagination } from "@/lib/api/response";
import { requireAdmin } from "@/lib/api/guard";
import { logActivity } from "@/lib/media/repository";
import { listAdminProducts } from "@/lib/products/repository";
import { CreateProductSchema, CATEGORY_VALUES } from "@/lib/validators/product";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const guard = await requireAdmin(request);
  if ("response" in guard) return guard.response;

  const url = new URL(request.url);
  const { page, limit, offset } = parsePagination(url, { page: 1, limit: 10, maxLimit: 100 });
  const categoryParam = url.searchParams.get("category");
  const category = CATEGORY_VALUES.includes(categoryParam as (typeof CATEGORY_VALUES)[number])
    ? (categoryParam as (typeof CATEGORY_VALUES)[number])
    : undefined;
  const sortParam = url.searchParams.get("sort") ?? "newest";
  const sort = ["newest", "oldest", "price-asc", "price-desc", "name"].includes(sortParam)
    ? (sortParam as "newest" | "oldest" | "price-asc" | "price-desc" | "name")
    : "newest";

  const db = await getDb();
  const { rows, total } = await listAdminProducts(db, {
    search: url.searchParams.get("search")?.trim() || undefined,
    category,
    brand: url.searchParams.get("brand")?.trim() || undefined,
    sort,
    limit,
    offset,
  });
  return ok({ items: rows, pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) } });
}

export async function POST(request: NextRequest) {
  const guard = await requireAdmin(request);
  if ("response" in guard) return guard.response;

  const parsed = await parseBody(request, CreateProductSchema);
  if ("response" in parsed) return parsed.response;
  const input = parsed.data;

  const db = await getDb();
  const existing = await db.select({ id: products.id }).from(products).where(eq(products.id, input.id)).get();
  if (existing) return fail("CONFLICT", "A product with this id already exists.");
  const slugTaken = await db.select({ id: products.id }).from(products).where(eq(products.slug, input.slug)).get();
  if (slugTaken) return fail("CONFLICT", "A product with this slug already exists.");

  await db.insert(products).values({
    id: input.id,
    slug: input.slug,
    name: input.name,
    brand: input.brand,
    category: input.category,
    price: input.price,
    originalPrice: input.originalPrice ?? null,
    rating: String(input.rating),
    reviews: input.reviews ?? 0,
    image: input.image,
    imageAlt: input.imageAlt ?? "",
    description: input.description,
    features: JSON.stringify(input.features ?? []),
    inStock: input.inStock ?? true,
    featured: input.featured ?? false,
    bestseller: input.bestseller ?? false,
    addedAt: input.addedAt,
  });

  await logActivity(db, {
    actorId: guard.user.id,
    actorEmail: guard.user.email,
    action: "create",
    entity: "product",
    entityId: input.id,
    summary: `Created product "${input.name}"`,
  });
  return ok({ id: input.id }, { status: 201 });
}
