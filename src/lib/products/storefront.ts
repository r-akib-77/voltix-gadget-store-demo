import { getDb } from "@/db/client";
import {
  countProducts as dbCountProducts,
  getBrands as dbGetBrands,
  getCategoryCounts as dbGetCategoryCounts,
  getFeaturedProducts as dbGetFeaturedProducts,
  getProductBySlug as dbGetProductBySlug,
  getRelatedProducts as dbGetRelatedProducts,
  listStorefrontProducts,
  type StorefrontProduct,
} from "@/lib/products/repository";

export { FREE_SHIPPING_THRESHOLD } from "@/data/products";

/** Server-only D1-backed storefront reads (Drizzle). Never import from client components. */
export async function getAllProducts(): Promise<StorefrontProduct[]> {
  return listStorefrontProducts(await getDb());
}

export async function getProductBySlug(slug: string): Promise<StorefrontProduct | null> {
  return dbGetProductBySlug(await getDb(), slug);
}

export async function getRelatedProducts(product: StorefrontProduct, limit = 4) {
  return dbGetRelatedProducts(await getDb(), product, limit);
}

export async function getFeaturedProducts(limit = 8) {
  return dbGetFeaturedProducts(await getDb(), limit);
}

export async function getBrands(): Promise<string[]> {
  return dbGetBrands(await getDb());
}

export async function getCategoryCounts(): Promise<Record<string, number>> {
  return dbGetCategoryCounts(await getDb());
}

export async function countProducts(): Promise<number> {
  return dbCountProducts(await getDb());
}
