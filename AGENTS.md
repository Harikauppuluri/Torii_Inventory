# ToriiMinds Inventory: guide for AI agents and contributors

Same rules as AGENTS.md. Deploying? Follow DEPLOY.md step by step.

## Commands
- `pnpm db:up && pnpm db:push && pnpm db:seed`: start local Mongo (Docker replica set), create indexes, load the legacy data
- `pnpm dev`: web on :5173, API on :3001
- `pnpm test` (needs `pnpm db:up` first) · `pnpm typecheck` · `pnpm build`
- After editing `prisma/schema.prisma`: run `npx prisma generate && pnpm db:push`, then **restart `pnpm dev`** (tsx watch keeps the old Prisma client).

## Rules we follow
- **Nothing hard-coded for users.** Labels, locations, categories, conditions and their status colours, area-type names, and table/template columns all come from the database (FieldDef, Setting, Block/Floor/Area, Category). Only the permission keys (`shared/permissions.ts`) and the core field keys live in code.
- **Routing.** `src/` is the route tree, and only `~`-prefixed files and folders are routes (`routeFilePrefix: '~'`). Feature code (queries, hooks, components) sits next to its route, without `~`.
- **State.** TanStack Query owns server state (`*.api.ts` files with `queryOptions`). Zustand holds only the access token (in memory) and UI preferences. Table and filter state lives in URL search params (`validateSearch` + zod).
- **Validation.** zod schemas in `shared/` are used by both client and server, and the server always re-validates.
- **Server imports use `.js` extensions**, because Vercel runs the API as unbundled ESM.
- **History.** Every quantity change writes a `StockTxn` (with the line's condition and, for imports, the `importJobId`). Stock is never hard-deleted, only archived.
- **UI.** coss ui (Base UI + Tailwind v4). Colours are black, white and the brand `#F05E22` only (no orange-tinted greys); hover is orange text on a neutral background. Every async section gets a Suspense skeleton and an error boundary (`components/boundary.tsx`). Long text uses `<Truncated>` (hover shows the full text). Tables use `<DataTable>` with fixed widths and a sticky actions column.
- **Charts.** Follow the dataviz method: condition colours come from the admin-set status, one y-axis per chart, legends, hover tooltips.
- **Security.**
  - The refresh token is an httpOnly cookie, rotated on every use and stored hashed. The access JWT is kept in memory only.
  - Rate limits are stored in Mongo (`server/rate-limit.ts`), so they hold across every Vercel instance.
  - Share-link and password-reset tokens are stored hashed.
  - Sensitive fields are stripped on the server.
- Keep it simple: no abstraction without a second use. Comment only the non-obvious *why*.
