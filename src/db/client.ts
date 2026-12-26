import { drizzle, type DrizzleD1Database } from "drizzle-orm/d1";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import * as schema from "@/db/schema";

export type AppDb = DrizzleD1Database<typeof schema>;

/** Minimal structural view of the Workers D1 binding (avoids a global type dependency). */
export interface D1DatabaseLike {
  prepare(query: string): unknown;
  batch(statements: unknown[]): Promise<unknown[]>;
  exec(query: string): Promise<unknown>;
  dump(): Promise<ArrayBuffer>;
}

export interface UploadsBucket {
  put(key: string, value: ArrayBuffer, options?: { httpMetadata?: { contentType?: string } }): Promise<unknown>;
  get(key: string): Promise<{ arrayBuffer(): Promise<ArrayBuffer>; httpMetadata?: { contentType?: string } } | null>;
  delete(key: string): Promise<void>;
}

export interface AppEnv {
  DB?: D1DatabaseLike;
  UPLOADS?: UploadsBucket;
  SESSION_SECRET?: string;
  ADMIN_BOOTSTRAP_EMAIL?: string;
}

/**
 * Resolve the Cloudflare bindings. Works in `next dev` (via
 * `initOpenNextCloudflareForDev`), `wrangler dev` and production Workers.
 */
export async function getEnv(): Promise<AppEnv> {
  const { env } = await getCloudflareContext({ async: true });
  return env as unknown as AppEnv;
}

export async function getDb(): Promise<AppDb> {
  const env = await getEnv();
  if (!env.DB) {
    throw new Error(
      "D1 binding `DB` is not configured. Add it to wrangler.jsonc and run `npm run db:setup`."
    );
  }
  return drizzle(env.DB, { schema });
}
