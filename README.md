# Voltix — Gadget Store Demo

[![Next.js](https://img.shields.io/badge/Next.js-15-000000?logo=nextdotjs&logoColor=white)](https://nextjs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
[![Cloudflare Workers](https://img.shields.io/badge/Cloudflare_Workers-OpenNext-F38020?logo=cloudflare&logoColor=white)](https://opennext.js.org/cloudflare)
[![D1 + Drizzle](https://img.shields.io/badge/D1-Drizzle_ORM-4B8BBE)](https://orm.drizzle.team)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](#license)

Voltix is a demo electronics store: a polished public storefront plus a password-protected
admin console, backed by Cloudflare D1 (via Drizzle ORM) and media storage on R2.

> **Demo notice** — Voltix is a portfolio project. Products, prices and stock are
> fictional. Cart, wishlist and newsletter state live in `localStorage`; checkout is
> simulated and submits nothing.

**Live site:** https://voltix-gadget-store-demo.pages.dev
**Repo:** https://github.com/r-akib-77/voltix-gadget-store-demo

---

## Screenshots

| Storefront home | Shop with filters | Product details |
| --- | --- | --- |
| ![Storefront home](./docs/screenshots/home.png) | ![Shop page with category filter and sort](./docs/screenshots/shop.png) | ![Product details](./docs/screenshots/product.png) |

| Admin dashboard | Admin products | Admin media library |
| --- | --- | --- |
| ![Admin dashboard](./docs/screenshots/admin-dashboard.png) | ![Admin products table](./docs/screenshots/admin-products.png) | ![Admin media library](./docs/screenshots/admin-media.png) |

| Admin product form | Admin login |
| --- | --- |
| ![Admin new product form](./docs/screenshots/admin-product-form.png) | ![Admin login](./docs/screenshots/admin-login.png) |

Captured on the local dev server at 1440×900 against the seeded catalogue.

## Features

- **Storefront** (`/`, `/shop`, `/product/[slug]`, `/cart`, `/checkout`, `/wishlist`)
  - 36-product catalogue loaded from D1; category counts and featured rail.
  - Filter sidebar + mobile drawer: multi-select categories & brands, price ranges,
    rating thresholds, in-stock / discounted toggles; six sort modes; URL-synced state
    (`src/lib/product-filters.ts`).
  - Slide-in cart and wishlist drawers plus full pages, persisted to `localStorage`
    (`voltix:cart:v1`, `voltix:wishlist:v1`).
  - Global search with keyboard-navigable suggestions; simulated checkout.
- **Admin console** (`/admin/*`, session-guarded)
  - Dashboard with KPIs and an activity feed of admin writes.
  - Products table with search, filter, sort and pagination; create / edit / delete
    with a media picker; auto-generated id and slug.
  - Media library: drag-and-drop upload (JPEG/PNG/WebP, 5 MB/file, 10 MB/request,
    batched client-side), inline alt editing, copy path, delete with confirmation.
  - Settings: password change and session info.
- **Security**
  - Password hashing with WebCrypto PBKDF2-SHA256 (Workers-native); HTTP-only session
    cookie; only SHA-256 token hashes stored in D1.
  - Login rate limiting by IP + email (10 attempts / 15 min).
  - Same-origin check on all state-changing admin requests; Zod validation on inputs.
  - Upload magic-byte sniffing, extension allowlist, path-traversal protection;
    `/uploads/[key]` serves only registered keys with `X-Content-Type-Options: nosniff`
    and an immutable cache header.

## Tech stack

| Layer      | Choice                                                      |
| ---------- | ----------------------------------------------------------- |
| Framework  | Next.js 15 (App Router, dynamic runtime on Cloudflare Workers via `@opennextjs/cloudflare`) |
| Language   | TypeScript (strict)                                         |
| Styling    | Tailwind CSS v4 (CSS-first `@theme` tokens) + scoped admin CSS |
| Motion     | Framer Motion (150–250 ms, `prefers-reduced-motion` aware)  |
| Database   | Cloudflare D1 + Drizzle ORM (`drizzle-orm/d1`)              |
| Media      | Cloudflare R2 (`UPLOADS` binding), local disk fallback in dev |
| Auth       | WebCrypto PBKDF2-SHA256 + D1-backed sessions               |
| Icons/Fonts | Lucide React; Inter + Space Grotesk (storefront), Fira Sans / Fira Code (admin) |

## Architecture

### System overview

```mermaid
flowchart LR
  subgraph Client["Browser"]
    SF["Storefront pages<br/>(route group (store))"]
    AD["Admin console<br/>/admin/*"]
  end

  subgraph Worker["Next.js 15 on Cloudflare Workers (OpenNext)"]
    LAY["(store)/layout.tsx<br/>loads catalogue"]
    GUARD["admin/(console)/layout.tsx<br/>getSessionUser()"]
    API["/api/admin/*<br/>requireAdmin()"]
    PUB["/api/products"]
    IMG["/uploads/[key]"]
    STOR["lib/media/storage.ts"]
  end

  subgraph CF["Cloudflare"]
    D1[("D1: voltix-db<br/>Drizzle schema")]
    R2[("R2: voltix-uploads")]
  end

  SF --> LAY --> D1
  SF --> PUB --> D1
  AD --> GUARD --> D1
  AD --> API --> D1
  API --> STOR
  IMG --> D1
  IMG --> STOR
  STOR -->|"UPLOADS bound"| R2
  STOR -->|"dev fallback"| DISK[".data/uploads (local FS)"]
```

- **Route groups keep the two UIs apart.** `src/app/layout.tsx` renders only
  `<html>/<body>`, fonts and metadata. Storefront chrome (Header, Footer, StoreProvider,
  drawers) lives in `src/app/(store)/layout.tsx`; the admin shell lives in
  `src/app/admin/(console)/layout.tsx`. `/admin/login` sits outside `(console)` so it has
  no sidebar.
- **Data access is centralised.** All SQL lives in `src/lib/products/repository.ts` and
  `src/lib/media/repository.ts`; bindings come from `getDb()` / `getEnv()` in
  `src/db/client.ts`. Storefront server reads are wrapped by
  `src/lib/products/storefront.ts`.
- **Admin writes use JSON APIs, not server actions.** The UI calls `/api/admin/*` through
  `src/lib/admin/api.ts`; every handler begins with `requireAdmin()`.
- **Admin styling is isolated** in `src/app/admin/admin.css`, scoped under `.admin-root`
  with `--adm-*` tokens; it never touches the storefront theme.

### Admin login flow

```mermaid
sequenceDiagram
  actor Admin
  participant UI as /admin/login
  participant Auth as POST /api/admin/auth
  participant RL as rate-limit.ts
  participant DB as D1
  Admin->>UI: email + password
  UI->>Auth: POST JSON
  Auth->>RL: isRateLimited(ip, email)
  RL->>DB: count login_attempts (15 min window)
  alt >= 10 attempts
    Auth-->>UI: 429 too many requests
  else allowed
    Auth->>DB: load admin_users by email
    Auth->>Auth: verify PBKDF2-SHA256 hash
    alt valid
      Auth->>DB: insert session (SHA-256 token hash), clear attempts
      Auth-->>UI: Set-Cookie voltix_admin_session (HttpOnly, SameSite=Lax, 8h)
      UI->>UI: redirect /admin
    else invalid
      Auth->>DB: record login_attempts row
      Auth-->>UI: 401 invalid credentials
    end
  end
```

### Database schema

```mermaid
erDiagram
  products {
    text id PK
    text slug
    text name
    text brand
    text category
    integer price
    integer original_price
    real rating
    integer reviews
    text image
    text image_alt
    text description
    text features "JSON string"
    integer in_stock
    integer featured
    integer bestseller
    text added_at
  }
  media {
    text id PK
    text storage_key
    text original_name
    text content_type
    integer size_bytes
    text alt
    text created_at
  }
  admin_users {
    text id PK
    text email
    text name
    text password_hash
    text role
    integer is_active
  }
  sessions {
    text id PK
    text user_id FK
    text token_hash
    integer expires_at
  }
  login_attempts {
    integer id PK
    text ip
    text email
    integer attempted_at
  }
  activity_log {
    integer id PK
    text actor_id
    text action
    text entity_type
    text entity_id
    text created_at
  }
  admin_users ||--o{ sessions : "has"
```

Schema source: `src/db/schema.ts`; migrations in `drizzle/` (generated with
`npx drizzle-kit generate`).

## Getting started

Prerequisites: Node.js 20+, npm, and (for deployment) a Cloudflare account with `wrangler`
authenticated.

```bash
npm install
npm run db:seed        # migrate local D1, seed 36 products, bootstrap admin
npm run dev            # http://localhost:3000
```

Dev admin credentials: `admin@voltix.local` / `voltix-admin-demo` (override with
`ADMIN_BOOTSTRAP_EMAIL` / `ADMIN_BOOTSTRAP_PASSWORD` before seeding; the seed only inserts
an admin when `admin_users` is empty).

### Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Next.js dev server with local D1/R2 bindings (`initOpenNextCloudflareForDev`) |
| `npm run typecheck` | `tsc --noEmit` (no test suite exists) |
| `npm run lint` | ESLint (flat config; `scripts/` ignored) |
| `npm run build` | Production Next.js build (dynamic, not a static export) |
| `npm run db:seed` | Migrate local D1 + re-run the idempotent seed |
| `npm run db:seed -- --remote` | Seed remote D1 (run `db:migrate:remote` first) |
| `npm run db:migrate` | Apply Drizzle migrations to local D1 |
| `npm run db:migrate:remote` | Apply Drizzle migrations to remote D1 |
| `npm run cf:preview` | Preview the built Worker locally |
| `npm run cf:build` | OpenNext build + `wrangler deploy` |
| `npm run cf:dev` | OpenNext build + `wrangler dev` |

Verify changes with `npm run typecheck && npm run lint && npm run build`.

### Configuration

Copy `.env.example` to `.env.local` (or `.dev.vars` for Wrangler):

| Variable | Notes |
| --- | --- |
| `NEXT_PUBLIC_SITE_URL` | Canonical URL for metadata and sitemap |
| `ADMIN_BOOTSTRAP_EMAIL` / `ADMIN_BOOTSTRAP_PASSWORD` | Used only by `scripts/db-seed.mjs`; password ≥ 10 chars |
| `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_D1_TOKEN`, `CLOUDFLARE_D1_DATABASE_ID` | Only for Drizzle Kit remote mode |

Bindings in `wrangler.jsonc`: D1 `DB` (database `voltix-db`) and R2 `UPLOADS`
(bucket `voltix-uploads`). Replace the placeholder `database_id` with the real D1 id
before deploying.

### Local database

Local D1 lives at `.wrangler/state/v3/d1/miniflare-D1DatabaseObject/voltix-db.sqlite`.
If the catalogue is empty after reseeding, re-run `npm run db:seed`. Seeded catalogue
source: `src/data/products.ts`; the DB is the runtime source of truth afterwards.

## Deployment

The app runs as a dynamic Next.js server on Cloudflare Workers through
`@opennextjs/cloudflare`:

```bash
npm run cf:build            # build + deploy the Worker
npm run cf:preview          # local preview of the built output
```

1. Create the D1 database and R2 bucket (or update `wrangler.jsonc` with your own names/ids).
2. Apply migrations to the remote DB: `npm run db:migrate:remote`.
3. Seed the remote catalogue and bootstrap admin: `npm run db:seed -- --remote`.
4. Deploy: `npm run cf:build`.

**Media caveat:** uploaded media is only persistent in production when the `UPLOADS` R2
binding exists. Workers isolates have no persistent local disk; the local-filesystem
fallback (`<cwd>/.data/uploads`) works only on Node/self-hosted/containerized runtimes.

## API routes

All admin endpoints return `{ data }` or `{ error: { code, message, details? } }` and
require a valid session plus a same-origin `Origin` header on state-changing requests.

| Method | Route | Purpose |
| --- | --- | --- |
| `POST` / `GET` / `DELETE` | `/api/admin/auth` | Login, current user, logout |
| `PATCH` | `/api/admin/auth/password` | Change password |
| `GET` | `/api/admin/dashboard` | KPIs and recent activity |
| `GET` / `POST` | `/api/admin/products` | Paginated list / create |
| `GET` / `PATCH` / `DELETE` | `/api/admin/products/[id]` | Read / update / delete (DELETE admin role only) |
| `GET` / `POST` | `/api/admin/uploads` | Paginated media list / multipart upload |
| `PATCH` / `DELETE` | `/api/admin/uploads/[id]` | Edit alt text / delete |
| `GET` | `/api/products` | Public catalogue |
| `GET` | `/uploads/[key]` | Serve stored media bytes |

## Currency

Prices are integer BDT and formatted through `src/lib/format-price.ts` on the storefront
and `src/lib/admin/format.ts` in the admin console. `FREE_SHIPPING_THRESHOLD` lives in
`src/data/products.ts`.

## Image credits

Seeded product photography uses freely licensed photos from
[Unsplash](https://unsplash.com) (Unsplash license: https://unsplash.com/license). No
endorsement claimed.

## Contact

- **Author:** Md. Rakibul Hasan
- **GitHub:** [@r-akib-77](https://github.com/r-akib-77)
- **Website:** https://noobrakib.dpdns.org/
- **Email:** [rakibulhasanrakib2004@gmail.com](mailto:rakibulhasanrakib2004@gmail.com)

## License

Released under the MIT License. See [`LICENSE`](./LICENSE) for details.

```text
MIT License

Copyright (c) 2026 Md. Rakibul Hasan

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Limitations (by design)

- No real payments, order fulfillment or shipping integration; checkout is simulated.
- Newsletter and checkout forms validate locally and submit nothing.
- Products, prices and stock are fictional.
