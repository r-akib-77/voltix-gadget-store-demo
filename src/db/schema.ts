import { sql } from "drizzle-orm";
import {
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

export const products = sqliteTable(
  "products",
  {
    id: text("id").primaryKey(),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    brand: text("brand").notNull(),
    category: text("category").notNull(),
    price: integer("price").notNull(),
    originalPrice: integer("original_price"),
    rating: text("rating").notNull().default("0"),
    reviews: integer("reviews").notNull().default(0),
    image: text("image").notNull(),
    imageAlt: text("image_alt").notNull().default(""),
    description: text("description").notNull(),
    /** JSON-encoded string[] (SQLite has no array type). */
    features: text("features").notNull().default("[]"),
    inStock: integer("in_stock", { mode: "boolean" }).notNull().default(true),
    featured: integer("featured", { mode: "boolean" }).notNull().default(false),
    bestseller: integer("bestseller", { mode: "boolean" }).notNull().default(false),
    addedAt: text("added_at").notNull(),
    createdAt: text("created_at").notNull().default(sql`(current_timestamp)`),
    updatedAt: text("updated_at").notNull().default(sql`(current_timestamp)`),
  },
  (table) => [
    uniqueIndex("products_slug_unique").on(table.slug),
    index("products_category_idx").on(table.category),
    index("products_brand_idx").on(table.brand),
  ]
);

export const media = sqliteTable(
  "media",
  {
    id: text("id").primaryKey(),
    /** Public relative URL, e.g. `/uploads/<uuid>.png`. Never absolute. */
    path: text("path").notNull(),
    /** Storage name on disk / in the uploads bucket: `<uuid>.<ext>`. */
    storageKey: text("storage_key").notNull(),
    /** Original (sanitized) upload filename, display only. */
    originalName: text("original_name").notNull(),
    mime: text("mime").notNull(),
    size: integer("size").notNull(),
    width: integer("width"),
    height: integer("height"),
    alt: text("alt").notNull().default(""),
    uploadedBy: text("uploaded_by"),
    createdAt: text("created_at").notNull().default(sql`(current_timestamp)`),
  },
  (table) => [
    uniqueIndex("media_storage_key_unique").on(table.storageKey),
    index("media_created_at_idx").on(table.createdAt),
  ]
);

export const adminUsers = sqliteTable(
  "admin_users",
  {
    id: text("id").primaryKey(),
    email: text("email").notNull(),
    name: text("name").notNull(),
    /** PBKDF2-HMAC-SHA256 hash, format `pbkdf2$<iterations>$<saltB64>$<hashB64>`. */
    passwordHash: text("password_hash").notNull(),
    /** `admin` | `editor`. */
    role: text("role").notNull().default("editor"),
    isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
    lastLoginAt: text("last_login_at"),
    createdAt: text("created_at").notNull().default(sql`(current_timestamp)`),
    updatedAt: text("updated_at").notNull().default(sql`(current_timestamp)`),
  },
  (table) => [uniqueIndex("admin_users_email_unique").on(table.email)]
);

export const sessions = sqliteTable(
  "sessions",
  {
    /** SHA-256 of the random session token (raw token lives only in the cookie). */
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => adminUsers.id, { onDelete: "cascade" }),
    expiresAt: text("expires_at").notNull(),
    createdAt: text("created_at").notNull().default(sql`(current_timestamp)`),
  },
  (table) => [index("sessions_user_idx").on(table.userId)]
);

export const loginAttempts = sqliteTable(
  "login_attempts",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    ip: text("ip").notNull(),
    email: text("email").notNull(),
    attemptedAt: integer("attempted_at").notNull(),
  },
  (table) => [index("login_attempts_ip_idx").on(table.ip, table.attemptedAt)]
);

export const activityLog = sqliteTable(
  "activity_log",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    actorId: text("actor_id"),
    actorEmail: text("actor_email"),
    action: text("action").notNull(),
    entity: text("entity").notNull(),
    entityId: text("entity_id"),
    summary: text("summary").notNull().default(""),
    createdAt: text("created_at").notNull().default(sql`(current_timestamp)`),
  },
  (table) => [index("activity_created_at_idx").on(table.createdAt)]
);
