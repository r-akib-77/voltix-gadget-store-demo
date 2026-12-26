import { and, asc, desc, eq, like, or, sql, type SQL } from "drizzle-orm";
import type { AppDb } from "@/db/client";
import { media, products } from "@/db/schema";
import type { Category } from "@/lib/validators/product";

export interface StorefrontProduct {
  id: string;
  slug: string;
  name: string;
  brand: string;
  category: Category;
  price: number;
  originalPrice?: number;
  rating: number;
  reviews: number;
  image: string;
  imageAlt: string;
  description: string;
  features: string[];
  inStock: boolean;
  featured: boolean;
  bestseller: boolean;
  addedAt: string;
}

type ProductRow = typeof products.$inferSelect;

export function toStorefrontProduct(row: ProductRow): StorefrontProduct {
  let features: string[] = [];
  try {
    const parsed = JSON.parse(row.features);
    if (Array.isArray(parsed)) features = parsed.filter((f): f is string => typeof f === "string");
  } catch {
    features = [];
  }
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    brand: row.brand,
    category: row.category as Category,
    price: row.price,
    originalPrice: row.originalPrice ?? undefined,
    rating: Number(row.rating),
    reviews: row.reviews,
    image: row.image,
    imageAlt: row.imageAlt,
    description: row.description,
    features,
    inStock: row.inStock,
    featured: row.featured,
    bestseller: row.bestseller,
    addedAt: row.addedAt,
  };
}

export async function listStorefrontProducts(db: AppDb): Promise<StorefrontProduct[]> {
  const rows = await db.select().from(products).orderBy(asc(products.addedAt));
  return rows.map(toStorefrontProduct);
}

export interface AdminProductFilters {
  search?: string;
  category?: Category;
  brand?: string;
  sort?: "newest" | "oldest" | "price-asc" | "price-desc" | "name";
  limit: number;
  offset: number;
}

const SORTS = {
  newest: desc(products.addedAt),
  oldest: asc(products.addedAt),
  "price-asc": asc(products.price),
  "price-desc": desc(products.price),
  name: asc(products.name),
} as const;

export async function listAdminProducts(db: AppDb, filters: AdminProductFilters) {
  const conditions: SQL[] = [];
  if (filters.search) {
    const needle = `%${filters.search.toLowerCase()}%`;
    conditions.push(
      or(
        like(sql`lower(${products.name})`, needle),
        like(sql`lower(${products.brand})`, needle),
        like(sql`lower(${products.slug})`, needle)
      )!
    );
  }
  if (filters.category) conditions.push(eq(products.category, filters.category));
  if (filters.brand) conditions.push(eq(products.brand, filters.brand));
  const where = conditions.length ? and(...conditions) : undefined;

  const [rows, total] = await Promise.all([
    db
      .select()
      .from(products)
      .where(where)
      .orderBy(SORTS[filters.sort ?? "newest"])
      .limit(filters.limit)
      .offset(filters.offset),
    db.select({ count: sql<number>`count(*)` }).from(products).where(where).get(),
  ]);
  return { rows: rows.map(toStorefrontProduct), total: total?.count ?? 0 };
}

export async function getProductById(db: AppDb, id: string): Promise<StorefrontProduct | null> {
  const row = await db.select().from(products).where(eq(products.id, id)).get();
  return row ? toStorefrontProduct(row) : null;
}

export async function getProductBySlug(db: AppDb, slug: string): Promise<StorefrontProduct | null> {
  const row = await db.select().from(products).where(eq(products.slug, slug)).get();
  return row ? toStorefrontProduct(row) : null;
}

export async function getProductsByIds(db: AppDb, ids: string[]): Promise<StorefrontProduct[]> {
  if (ids.length === 0) return [];
  const rows = await db
    .select()
    .from(products)
    .where(or(...ids.map((id) => eq(products.id, id))));
  const byId = new Map(rows.map((row) => [row.id, toStorefrontProduct(row)]));
  return ids.map((id) => byId.get(id)).filter((p): p is StorefrontProduct => p != null);
}

export async function getRelatedProducts(db: AppDb, product: StorefrontProduct, limit = 4) {
  const rows = await db
    .select()
    .from(products)
    .where(and(eq(products.category, product.category), sql`${products.id} != ${product.id}`))
    .limit(limit);
  if (rows.length >= limit) return rows.map(toStorefrontProduct);
  const fallback = await db
    .select()
    .from(products)
    .where(sql`${products.id} != ${product.id} AND ${products.category} != ${product.category}`)
    .limit(limit - rows.length);
  return [...rows, ...fallback].map(toStorefrontProduct);
}

export async function getFeaturedProducts(db: AppDb, limit = 8) {
  const rows = await db
    .select()
    .from(products)
    .where(eq(products.featured, true))
    .orderBy(desc(products.rating))
    .limit(limit);
  return rows.map(toStorefrontProduct);
}

export async function getCategoryCounts(db: AppDb): Promise<Record<string, number>> {
  const rows = await db
    .select({ category: products.category, count: sql<number>`count(*)` })
    .from(products)
    .groupBy(products.category);
  const counts: Record<string, number> = {};
  for (const row of rows) counts[row.category] = row.count;
  return counts;
}

export async function countProducts(db: AppDb): Promise<number> {
  const row = await db.select({ count: sql<number>`count(*)` }).from(products).get();
  return row?.count ?? 0;
}

export async function getBrands(db: AppDb): Promise<string[]> {
  const rows = await db.selectDistinct({ brand: products.brand }).from(products).orderBy(asc(products.brand));
  return rows.map((row) => row.brand);
}

export interface AdminStats {
  productCount: number;
  featuredCount: number;
  outOfStock: number;
  discounted: number;
  mediaCount: number;
  mediaBytes: number;
}

export async function getAdminStats(db: AppDb): Promise<AdminStats> {
  const [agg, mediaAgg] = await Promise.all([
    db
      .select({
        productCount: sql<number>`count(*)`,
        featuredCount: sql<number>`sum(case when ${products.featured} = 1 then 1 else 0 end)`,
        outOfStock: sql<number>`sum(case when ${products.inStock} = 0 then 1 else 0 end)`,
        discounted: sql<number>`sum(case when ${products.originalPrice} is not null and ${products.originalPrice} > ${products.price} then 1 else 0 end)`,
      })
      .from(products)
      .get(),
    db
      .select({ count: sql<number>`count(*)`, bytes: sql<number>`coalesce(sum(size), 0)` })
      .from(media)
      .get(),
  ]);
  return {
    productCount: agg?.productCount ?? 0,
    featuredCount: agg?.featuredCount ?? 0,
    outOfStock: agg?.outOfStock ?? 0,
    discounted: agg?.discounted ?? 0,
    mediaCount: mediaAgg?.count ?? 0,
    mediaBytes: mediaAgg?.bytes ?? 0,
  };
}
