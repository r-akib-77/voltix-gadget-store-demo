/**
 * Repeatable database setup for local development.
 *
 * 1. Applies Drizzle migrations to the local Wrangler D1 database.
 * 2. Seeds the 36-product catalogue from `src/data/products.ts` (INSERT OR
 *    IGNORE, so re-running never overwrites admin edits).
 * 3. Creates the initial admin account when `admin_users` is empty, using
 *    ADMIN_BOOTSTRAP_EMAIL / ADMIN_BOOTSTRAP_PASSWORD (dev default below).
 *
 * Usage: `npm run db:seed`  |  `npm run db:seed -- --remote`  |  `--no-migrate`
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
process.chdir(root);

const DB_NAME = "voltix-db";
const TMP_SQL = path.join(root, ".wrangler", "seed-tmp.sql");

function run(args) {
  const isWindows = process.platform === "win32";
  const result = spawnSync(isWindows ? "npx" : "npx", args, {
    stdio: "inherit",
    shell: isWindows,
  });
  if (result.error) console.error(result.error);
  if (result.status !== 0) {
    console.error(`\nCommand failed: npx ${args.join(" ")}`);
    process.exit(result.status ?? 1);
  }
}

function d1Execute(sql, { remote = false } = {}) {
  mkdirSync(path.dirname(TMP_SQL), { recursive: true });
  writeFileSync(TMP_SQL, sql, "utf8");
  run(["wrangler", "d1", "execute", DB_NAME, remote ? "--remote" : "--local", "--file", TMP_SQL]);
}

function sqlString(value) {
  if (value == null) return "NULL";
  return `'${String(value).replace(/'/g, "''")}'`;
}

/** Minimal PBKDF2-HMAC-SHA256 hash matching `src/lib/auth/password.ts`. */
async function hashPassword(password) {
  const iterations = 100_000;
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations },
    key,
    256
  );
  const b64 = (bytes) => Buffer.from(bytes).toString("base64");
  return `pbkdf2$${iterations}$${b64(salt)}$${b64(new Uint8Array(bits))}`;
}

async function main() {
  const args = new Set(process.argv.slice(2));
  const remote = args.has("--remote");
  const skipMigrate = args.has("--no-migrate");

  if (!skipMigrate && !remote) {
    const dbFile = path.join(".wrangler", "state", "v3", "d1", "miniflare-D1DatabaseObject", "voltix-db.sqlite");
    if (!existsSync(dbFile)) {
      console.log("· Initialising local D1 database (first run)…");
      d1Execute("SELECT 1;");
    }
    console.log("· Applying Drizzle migrations…");
    run(["wrangler", "d1", "migrations", "apply", DB_NAME, "--local"]);
  }

  const { PRODUCTS } = await import("../src/data/products.ts");
  console.log(`· Seeding ${PRODUCTS.length} products…`);
  const productSql = PRODUCTS.map((p) => {
    const values = [
      sqlString(p.id),
      sqlString(p.slug),
      sqlString(p.name),
      sqlString(p.brand),
      sqlString(p.category),
      p.price,
      p.originalPrice ?? "NULL",
      sqlString(String(p.rating)),
      p.reviews ?? 0,
      sqlString(p.image),
      sqlString(p.imageAlt ?? ""),
      sqlString(p.description),
      sqlString(JSON.stringify(p.features ?? [])),
      p.inStock ? 1 : 0,
      p.featured ? 1 : 0,
      p.bestseller ? 1 : 0,
      sqlString(p.addedAt),
    ];
    return `INSERT OR IGNORE INTO products (id, slug, name, brand, category, price, original_price, rating, reviews, image, image_alt, description, features, in_stock, featured, bestseller, added_at) VALUES (${values.join(", ")});`;
  }).join("\n");
  d1Execute(productSql, { remote });

  const email = (process.env.ADMIN_BOOTSTRAP_EMAIL ?? "admin@voltix.local").toLowerCase();
  const password = process.env.ADMIN_BOOTSTRAP_PASSWORD ?? "voltix-admin-demo";
  if (password.length < 10) {
    console.error("ADMIN_BOOTSTRAP_PASSWORD must be at least 10 characters.");
    process.exit(1);
  }
  const adminSql = `INSERT OR IGNORE INTO admin_users (id, email, name, password_hash, role, is_active) VALUES (${sqlString(
    crypto.randomUUID()
  )}, ${sqlString(email)}, 'Store Admin', ${sqlString(await hashPassword(password))}, 'admin', 1);`;
  d1Execute(adminSql, { remote });

  console.log(`\nDone. Admin login: ${email}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
