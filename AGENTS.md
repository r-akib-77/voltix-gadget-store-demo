# AGENTS.md

Voltix: gadget-store demo with a public storefront plus a password-protected admin console. Next.js 15 App Router (dynamic runtime, not static export), React 19, Tailwind v4 (CSS-first `@theme` in `src/app/globals.css`), Framer Motion, TypeScript strict. Data lives in Cloudflare D1 via Drizzle ORM (`drizzle-orm/d1`); media lives in R2 (`UPLOADS` binding) or local disk in dev. Runs on Cloudflare Workers through `@opennextjs/cloudflare` (`wrangler.jsonc`). Cart/wishlist still persist in `localStorage`; checkout is still simulated and submits nothing.

## Commands

```bash
npm run dev                # next dev :3000 (D1/R2 bindings via initOpenNextCloudflareForDev in next.config.mjs)
npm run typecheck          # tsc --noEmit (no test suite exists)
npm run lint               # eslint . (flat config; scripts/ is ignored)
npm run build              # next build (dynamic; NOT a static export anymore)
npm run db:seed            # migrate local D1 + seed 36 products + bootstrap admin (scripts/db-seed.mjs)
npm run db:migrate         # wrangler d1 migrations apply voltix-db --local
npm run db:migrate:remote  # apply migrations to the remote D1
npm run cf:build           # opennextjs-cloudflare build && wrangler deploy
npm run cf:preview         # opennextjs-cloudflare preview
npm run cf:dev             # opennextjs-cloudflare build && wrangler dev
```

No tests or CI. Verify changes with `npm run typecheck && npm run lint && npm run build`. First-time local setup: `npm run db:seed`. Local D1 lives at `.wrangler/state/v3/d1/miniflare-D1DatabaseObject/voltix-db.sqlite`; dev admin is `admin@voltix.local` / `voltix-admin-demo` (override with `ADMIN_BOOTSTRAP_EMAIL` / `ADMIN_BOOTSTRAP_PASSWORD`; seeding only inserts when `admin_users` is empty).

## Routes and layout boundaries

- Storefront lives in the route group `src/app/(store)/`: `/`, `/shop`, `/product/[id]`, `/cart`, `/checkout`, `/wishlist`. Its layout owns Header/Footer/StoreProvider/Toaster and loads the product catalogue from D1, falling back to `[]` if the DB is unreachable.
- Root `src/app/layout.tsx` only renders `<html>/<body>`, fonts and metadata. Do not put storefront chrome there: `/admin/*` must not inherit it.
- Admin console is `src/app/admin/`: `/admin/login` is standalone (no shell); everything else is in the `(console)` route group whose layout redirects unauthenticated users to `/admin/login` via `getSessionUser()`. Pages: dashboard `/admin`, `/admin/products`, `/admin/products/new`, `/admin/products/[id]` (keyed by product **id**), `/admin/media`, `/admin/settings`.
- `/product/[id]` on the storefront is keyed by `product.slug`, not `product.id` (they currently match). Missing slug 404s.
- Admin design system is `src/app/admin/admin.css`, every selector scoped under `.admin-root` with `--adm-*` tokens (`#0F172A`/`#1B2336`/`#475569`/`#94A3B8`/`#22C55E`/`#EF4444`, Fira Sans/Fira Code via `next/font` in `src/app/admin/layout.tsx`). Never edit `src/app/globals.css` or public components for admin styling; never use emoji icons in admin (Lucide SVG only).
- Public pages are server components; interactive pieces are client islands marked `"use client"`. Do not add server actions for admin writes: the admin UI calls `/api/admin/*` JSON endpoints.

## API routes

- All under `src/app/api/admin/*` return `{ data }` or `{ error: { code, message, details? } }` via `src/lib/api/response.ts` (`ok`, `fail`, `parseBody`, `parsePagination`; error codes in `ErrorCode`). Client helper: `src/lib/admin/api.ts` (`api()`, `ApiError`).
- Every admin handler starts with `requireAdmin(request, { roles? })` from `src/lib/api/guard.ts`: checks the session cookie and rejects cross-origin state-changing requests (Origin host must equal Host). Destructive DELETE routes require `roles: ["admin"]`; the UI passes `canDelete={user.role === "admin"}`.
- Routes: `/api/admin/auth` (POST login / GET me / DELETE logout, rate-limited by ip+email: 10 attempts / 15 min), `/api/admin/auth/password` (PATCH), `/api/admin/dashboard` (GET), `/api/admin/products` (GET paginated / POST), `/api/admin/products/[id]` (GET / PATCH / DELETE), `/api/admin/uploads` (GET paginated / POST multipart), `/api/admin/uploads/[id]` (PATCH alt / DELETE), public `/api/products` (GET all), `/uploads/[key]` (GET media bytes).
- Zod validation lives in `src/lib/validators/product.ts` (`CreateProductSchema`, `UpdateProductSchema`, `CATEGORY_VALUES`). A new category must be added to `CATEGORY_VALUES` and to `CATEGORY_OPTIONS` in `src/lib/admin/types.ts`.

## Database and data access

- Schema: `src/db/schema.ts` (products, media, admin_users, sessions, login_attempts, activity_log). Migrations in `drizzle/`, generated with `npx drizzle-kit generate`; `drizzle.config.ts` targets the local sqlite file unless `CLOUDFLARE_ACCOUNT_ID` + `CLOUDFLARE_D1_TOKEN` are set.
- Always get D1 through `getDb()` / `getEnv()` in `src/db/client.ts` (`getCloudflareContext({ async: true })`). Bindings are `DB` (D1) and `UPLOADS` (R2). `D1DatabaseLike`/`UploadsBucket` are structural interfaces to avoid the global Workers type dependency.
- Queries live in `src/lib/products/repository.ts` and `src/lib/media/repository.ts`; storefront server reads are wrapped in `src/lib/products/storefront.ts`. Keep SQL out of components and route handlers.
- `products.features` is a JSON string column; `toStorefrontProduct` parses it into `string[]`. `originalPrice` is `number | null` in Drizzle but `undefined` in `StorefrontProduct`; use `toAdminProduct()` from `src/lib/admin/types.ts` when passing a product into admin UI.
- Seeded catalogue source is `src/data/products.ts`; the DB is the runtime source of truth after seeding. `logActivity()` records admin create/update/delete and feeds the dashboard.

## Auth and media

- Auth: `src/lib/auth/*`. Passwords are WebCrypto PBKDF2-SHA256 (`pbkdf2$<iterations>$<saltB64>$<hashB64>`), no native bcrypt on Workers. Sessions are random tokens in an HTTP-only `voltix_admin_session` cookie (SameSite=Lax, Secure in production, 8h); only the SHA-256 hash is stored in D1. Do not change the hash format without updating `scripts/db-seed.mjs`, which duplicates it.
- Media storage: `src/lib/media/storage.ts` picks R2 when `env.UPLOADS` is bound, otherwise local FS at `<cwd>/.data/uploads`. Workers isolates have no persistent disk: local FS only works on Node/self-hosted/containerized runtimes; production relies on R2.
- Upload rules (`src/lib/media/validate.ts`): JPEG/PNG/WebP only, 5 MB/file, 10 MB/request (HTTP 413), max 5 files per request; magic-byte sniffing must match declared type and extension; SVG/script/executable extensions blocked. Stored as `<uuid>.<ext>`; path traversal is blocked with `path.basename` + prefix check. Client pre-checks reuse `MAX_FILE_BYTES`/`MAX_REQUEST_BYTES`/`ALLOWED_TYPES`; the media UI batches files to stay under the 10 MB request cap.
- `/uploads/[key]` serves only flat keys that exist in the `media` table, with `Content-Type` from the DB record, `X-Content-Type-Options: nosniff`, and immutable cache headers. In admin UI use raw `<img>` (eslint-disable `@next/next/no-img-element`) for `/uploads/*` and admin thumbnails; the storefront still uses `ProductImage`.
- Upload requests are `multipart/form-data` with repeated `file` fields and optional `alt`.

## Storefront logic

- `src/lib/product-filters.ts`: single source of truth for filtering, sorting and URL query serialization (`filterProducts`, `sortProducts`, `filtersFromParams`, `paramsFromFilters`). Shop and header search both use it; change filter behavior there.
- `src/components/providers/StoreProvider.tsx`: client context for cart, wishlist, drawers, toasts, gated by a `hydrated` flag; it now also receives `products` as props from `(store)/layout.tsx`. Read via `src/hooks/use-cart.ts`. Storage keys are versioned (`voltix:cart:v1`, `voltix:wishlist:v1`); bump versions if the stored shape changes.
- Prices are integer BDT; formatting goes through `src/lib/format-price.ts` on the storefront and `src/lib/admin/format.ts` in admin. `FREE_SHIPPING_THRESHOLD` is exported from `src/data/products.ts`.
- `src/components/ui/ProductImage.tsx` wraps storefront product images and falls back to `public/product-placeholder.svg`; use it instead of raw `<img>` there.

## Scripts, env and deploy

- `scripts/` holds utilities run directly with `node`, ignored by eslint: `db-seed.mjs`, image verification/harvesting, and legacy Cloudflare Pages Direct Upload helpers (`pages-deploy-assets.mjs` needs `PAGES_JWT`, `harvest-images.mjs` needs `GH_TOKEN`). `preview-server.mjs` only served the old static `out/`; prefer `npm run dev` or `npm run cf:preview`.
- `public/_headers` controls caching/security headers for static assets; `_headers` is also copied into `.open-next/assets`.
- Env: `NEXT_PUBLIC_SITE_URL` feeds SEO metadata and the sitemap (fallback `https://voltix-gadget-store-demo.pages.dev`). `ADMIN_BOOTSTRAP_EMAIL`/`ADMIN_BOOTSTRAP_PASSWORD` are read by the seed script. `wrangler.jsonc` has a placeholder D1 `database_id`; replace it with the real id before `wrangler deploy`.
- Windows/PowerShell: `spawnSync` of `npx` needs `shell: true`; wrangler prints a harmless migration banner.

## Conventions

- Import alias `@/*` -> `src/*`.
- Copy uses ৳ (BDT) and en-dashes/typographic characters freely; match existing style.
- Motion durations are 150-250 ms and must respect `prefers-reduced-motion`; admin CSS enforces this globally under `.admin-root`.
- Admin style: visible focus rings, `cursor-pointer`, no emoji icons, glass/subtle borders, dense tables.
- Docs: `README.md` uses Mermaid blocks rendered natively by GitHub; no docs site or Mermaid config exists in the repo.
