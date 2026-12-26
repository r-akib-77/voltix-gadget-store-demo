import { z } from "zod";

export const CATEGORY_VALUES = [
  "smartphones",
  "headphones",
  "earbuds",
  "smartwatches",
  "speakers",
  "tablets",
  "accessories",
] as const;
export type Category = (typeof CATEGORY_VALUES)[number];

export const CreateProductSchema = z.object({
  id: z.string().min(1).max(80).regex(/^[a-z0-9-]+$/, "lowercase letters, numbers and hyphens only"),
  slug: z.string().min(1).max(120).regex(/^[a-z0-9-]+$/, "lowercase letters, numbers and hyphens only"),
  name: z.string().min(1).max(200),
  brand: z.string().min(1).max(100),
  category: z.enum(CATEGORY_VALUES),
  price: z.number().int().min(0),
  originalPrice: z.number().int().min(0).optional(),
  rating: z.coerce.number().min(0).max(5),
  reviews: z.coerce.number().int().min(0).optional(),
  image: z.string().url(),
  imageAlt: z.string().max(500).optional(),
  description: z.string().max(2000),
  features: z.array(z.string()).optional(),
  inStock: z.boolean().optional(),
  featured: z.boolean().optional(),
  bestseller: z.boolean().optional(),
  addedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export const UpdateProductSchema = CreateProductSchema.partial();

export const PaginationSchema = z.object({
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
  search: z.string().optional(),
  category: z.enum(CATEGORY_VALUES).optional(),
  brand: z.string().optional(),
  sort: z.enum(["featured", "newest", "price-asc", "price-desc", "rating", "discount"]).optional(),
});
