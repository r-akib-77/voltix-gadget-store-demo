import { and, eq, ne } from "drizzle-orm";
import { NextRequest } from "next/server";
import { getDb } from "@/db/client";
import { products } from "@/db/schema";
import { fail, ok, parseBody } from "@/lib/api/response";
import { requireAdmin } from "@/lib/api/guard";
import { logActivity } from "@/lib/media/repository";
import { getProductById } from "@/lib/products/repository";
import { UpdateProductSchema } from "@/lib/validators/product";

export const runtime = "nodejs";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(request: NextRequest, context: RouteContext) {
  const guard = await requireAdmin(request);
  if ("response" in guard) return guard.response;
  const { id } = await context.params;
  const db = await getDb();
  const product = await getProductById(db, id);
  if (!product) return fail("NOT_FOUND", "Product not found.");
  return ok({ product });
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  const guard = await requireAdmin(request);
  if ("response" in guard) return guard.response;
  const { id } = await context.params;

  const parsed = await parseBody(request, UpdateProductSchema);
  if ("response" in parsed) return parsed.response;
  const input = parsed.data;

  const db = await getDb();
  const existing = await db.select().from(products).where(eq(products.id, id)).get();
  if (!existing) return fail("NOT_FOUND", "Product not found.");

  if (input.slug && input.slug !== existing.slug) {
    const clash = await db
      .select({ id: products.id })
      .from(products)
      .where(and(eq(products.slug, input.slug), ne(products.id, id)))
      .get();
    if (clash) return fail("CONFLICT", "A product with this slug already exists.");
  }

  const updates: Partial<typeof products.$inferInsert> = { updatedAt: new Date().toISOString() };
  if (input.slug !== undefined) updates.slug = input.slug;
  if (input.name !== undefined) updates.name = input.name;
  if (input.brand !== undefined) updates.brand = input.brand;
  if (input.category !== undefined) updates.category = input.category;
  if (input.price !== undefined) updates.price = input.price;
  if (input.originalPrice !== undefined) updates.originalPrice = input.originalPrice;
  if (input.rating !== undefined) updates.rating = String(input.rating);
  if (input.reviews !== undefined) updates.reviews = input.reviews;
  if (input.image !== undefined) updates.image = input.image;
  if (input.imageAlt !== undefined) updates.imageAlt = input.imageAlt;
  if (input.description !== undefined) updates.description = input.description;
  if (input.features !== undefined) updates.features = JSON.stringify(input.features);
  if (input.inStock !== undefined) updates.inStock = input.inStock;
  if (input.featured !== undefined) updates.featured = input.featured;
  if (input.bestseller !== undefined) updates.bestseller = input.bestseller;
  if (input.addedAt !== undefined) updates.addedAt = input.addedAt;

  await db.update(products).set(updates).where(eq(products.id, id));
  await logActivity(db, {
    actorId: guard.user.id,
    actorEmail: guard.user.email,
    action: "update",
    entity: "product",
    entityId: id,
    summary: `Updated product "${updates.name ?? existing.name}"`,
  });
  return ok({ id });
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  const guard = await requireAdmin(request, { roles: ["admin"] });
  if ("response" in guard) return guard.response;
  const { id } = await context.params;

  const db = await getDb();
  const existing = await db.select({ name: products.name }).from(products).where(eq(products.id, id)).get();
  if (!existing) return fail("NOT_FOUND", "Product not found.");

  await db.delete(products).where(eq(products.id, id));
  await logActivity(db, {
    actorId: guard.user.id,
    actorEmail: guard.user.email,
    action: "delete",
    entity: "product",
    entityId: id,
    summary: `Deleted product "${existing.name}"`,
  });
  return ok({ id });
}
