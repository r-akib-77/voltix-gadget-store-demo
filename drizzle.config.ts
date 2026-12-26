import { defineConfig } from "drizzle-kit";

/**
 * Drizzle Kit talks to D1 over its HTTP API when remote credentials are set,
 * otherwise it targets the local Wrangler D1 sqlite file so `db:migrate` and
 * `db:seed` work offline.
 */
const remote =
  process.env.CLOUDFLARE_ACCOUNT_ID && process.env.CLOUDFLARE_D1_TOKEN
    ? {
        driver: "d1-http" as const,
        dbCredentials: {
          accountId: process.env.CLOUDFLARE_ACCOUNT_ID,
          databaseId: process.env.CLOUDFLARE_D1_DATABASE_ID ?? "",
          token: process.env.CLOUDFLARE_D1_TOKEN,
        },
      }
    : {
        dbCredentials: {
          url: ".wrangler/state/v3/d1/miniflare-D1DatabaseObject/voltix-db.sqlite",
        },
      };

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "sqlite",
  ...remote,
});
