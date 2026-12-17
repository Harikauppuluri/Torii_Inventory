# ToriiMinds Inventory

Inventory management for campus blocks, floors and rooms: role-based access, controlled public share links, bulk Excel import/export, and every label and name configurable from the admin screens.

**Stack:** Vite + React 19 · TanStack Router (file-based) + Query · Zustand · coss ui (Base UI + Tailwind v4) · Express 5 · Prisma 6 · MongoDB · zod on both sides · deployed as one Vercel project.

## Run locally

Prerequisites (pinned, tested with these):
- Node.js 24.7 (`.nvmrc`; 22 or later works)
- pnpm 9.4.0 (`corepack enable` picks it up from `packageManager`)
- Docker 29 with Compose v5, for MongoDB 8 run as a single-node replica set

Agents: see AGENTS.md / CLAUDE.md for the rules, and DEPLOY.md for the step-by-step production deploy.

```bash
pnpm install
cp .env.example .env      # local defaults work as-is
pnpm db:up                # MongoDB 8 as a single-node replica set (Prisma needs one)
pnpm db:push              # create indexes / unique constraints
pnpm db:seed              # import seed/legacy.xlsx (1,389 units, reconciled to the workbook total)
pnpm dev                  # web http://localhost:5173 · api http://localhost:3001
```

Sign in with the default admin from `.env` (`harika@toriiminds.com` / `toriiminds@123`). You are asked to change the password on first sign-in.

```bash
pnpm test        # unit + API tests against a throwaway DB on the local Docker Mongo
pnpm typecheck
pnpm build
```

## Deploy (Vercel + MongoDB Atlas)

The full runbook is in DEPLOY.md. Short version:

1. In Atlas, create a cluster and a database user, and allow Vercel's egress (or `0.0.0.0/0`) under Network Access.
2. Set the environment variables in Vercel (Production and Preview):
   `DATABASE_URL` (the `mongodb+srv://…/torii` string), `JWT_SECRET` (a long random string), `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME`.
3. Create the indexes once against Atlas: `DATABASE_URL="<atlas uri>" pnpm db:push`, then optionally `pnpm db:seed`.
4. Deploy (`vercel deploy` or a Git push). `vercel.json` serves the SPA from `dist/` and routes `/api/*` to one Express function (`api/index.ts`).

The first request creates the default roles, fields, settings and admin user if they are missing.

## How it's organised

```
api/index.ts          Vercel Function entry (exports the Express app)
server/               Express API
  modules/            auth · users/roles · config (settings, locations, categories, fields) · stock · import · share
  middleware/auth.ts  JWT verification + requirePermission()
  scripts/            legacy workbook parser + seed
shared/               used by client AND server: permissions, zod schemas, field config + row schema, Intl formatting
prisma/schema.prisma  relational-style models (ids + relations) so moving to SQL is mostly a provider change
src/                  React app. src/ IS the route tree:
  ~__root.tsx         only files/folders starting with "~" are routes (routeFilePrefix)
  ~_unauthorized/     public: ~login, ~share/~$token
  ~_authorized/       signed-in: dashboard, ~stock, ~locations, ~import, ~admin/*, ~account
                      each route folder holds its own *.api.ts (queries/mutations), hooks and components
  components/ui/      coss ui primitives        components/   shared building blocks (DataTable, Boundary, …)
  lib/  stores/       api client, config, Excel, guards · zustand (auth token in memory, theme)
```

## Key behaviour

- **Auth:** a 15-minute access JWT kept in memory, plus a 7-day refresh token in an httpOnly SameSite=Strict cookie, rotated on every use and stored hashed. Changing a password, role or active status signs the user out everywhere.
- **Roles:** admins build roles from permission checkboxes (`shared/permissions.ts`). Routes, menus, buttons and the API all check the same keys.
- **Nothing hard-coded:** block, floor and area names, categories, conditions, column labels and order, and which columns appear in the table and template all live in the database (Admin → Locations / Categories / Fields & labels). Custom fields are supported.
- **Share links:** read-only, with an optional expiry, revocable, scoped to blocks, floors and categories, with per-link hidden columns. Sensitive fields (e.g. *Issued To*) are never shared. Lookup is by hash; the token is stored AES-256-GCM-encrypted (key derived from `JWT_SECRET`) so admins can copy a link again later. Rotating `JWT_SECRET` keeps old links working but makes them un-copyable.
- **Bulk import:** the template is generated from the current field config. The browser parses the file in a Web Worker and validates every row with the same zod schema the server re-checks. Rows are uploaded in 250-row chunks, keyed by file hash, so you can resume after a reload or dropped connection, and they stay under Vercel's 4.5 MB body limit. Each chunk is applied once in a transaction. **Add** increases matching lines; **Set** makes each line equal its total in the file.
- **Export:** the current filtered view, all stock, or a full backup in the import-template layout (re-importable). Workbooks are built in the browser.
- **History:** every quantity change writes a `StockTxn` (who, what, why, and the line's condition at that moment). Condition changes are logged as a move from one condition to another, and removing stock archives it and logs the removal, so the history can be replayed.
- **Dashboard trends:** month-end stock by condition (stacked area) and *issued to staff* vs *in store* (lines) are rebuilt from that history (`GET /stock/trends`), plus units by category (ranked bars, top 10 + Other) and the current condition mix. Chart colours: brand orange `#F05E22`, with series and status colours checked for colour-blind separation.
