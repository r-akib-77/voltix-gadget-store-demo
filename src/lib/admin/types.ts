/** Types mirroring the admin API JSON shapes (client-safe, no server imports). */

export interface AdminUser {
  id: string;
  email: string;
  name: string;
  role: "admin" | "editor";
}

export interface AdminProduct {
  id: string;
  slug: string;
  name: string;
  brand: string;
  category: string;
  price: number;
  originalPrice: number | null;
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

/**
 * Structural input accepted by `toAdminProduct`. The storefront repository
 * yields `originalPrice?: number`, the admin API yields `number | null`; this
 * normalises both into one shape at the boundary so components never branch.
 */
export interface AdminProductSource {
  id: string;
  slug: string;
  name: string;
  brand: string;
  category: string;
  price: number;
  originalPrice?: number | null;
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

export function toAdminProduct(source: AdminProductSource): AdminProduct {
  return { ...source, originalPrice: source.originalPrice ?? null, category: source.category };
}

export interface Paginated<T> {
  items: T[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}

export interface MediaItem {
  id: string;
  path: string;
  storageKey: string;
  originalName: string;
  mime: string;
  size: number;
  width: number | null;
  height: number | null;
  alt: string;
  uploadedBy: string | null;
  createdAt: string;
}

export interface ActivityEntry {
  id: number;
  actorId: string | null;
  actorEmail: string | null;
  action: string;
  entity: string;
  entityId: string | null;
  summary: string;
  createdAt: string;
}

export interface AdminStats {
  productCount: number;
  featuredCount: number;
  outOfStock: number;
  discounted: number;
  mediaCount: number;
  mediaBytes: number;
}

export interface DashboardData {
  stats: AdminStats;
  recent: ActivityEntry[];
}

export interface Category {
  value: string;
  label: string;
}

export const CATEGORY_OPTIONS: Category[] = [
  { value: "smartphones", label: "Smartphones" },
  { value: "headphones", label: "Headphones" },
  { value: "earbuds", label: "Earbuds" },
  { value: "smartwatches", label: "Smartwatches" },
  { value: "speakers", label: "Speakers" },
  { value: "tablets", label: "Tablets" },
  { value: "accessories", label: "Accessories" },
];
