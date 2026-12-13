# Project context for Claude

Take-home assignment for a **Junior Full-Stack TypeScript Developer** selection round:
an **Expense & Purchase Management System** (dashboard, expenses, purchases, vendors, transactions).
The developer (Vikas) talks in Hindi/Hinglish — reply the same way.

## Stack
- `server/` — Node.js + Express 5 + TypeScript, **Prisma 6** (PostgreSQL), Zod 4, Vitest
- `client/` — React 19 + Vite + TypeScript, Tailwind v4, Recharts, React Hook Form + Zod, TanStack Query, Sonner
- The user explicitly chose **Prisma** (do not switch ORMs).

## Run
```bash
cd server && npm install && cp .env.example .env   # set DATABASE_URL
npm run db:setup    # prisma migrate dev --name init + seed (commit prisma/migrations/)
npm run dev         # http://localhost:4000/api
npm test            # 27 unit tests (money maths + validators)

cd client && npm install && npm run dev   # http://localhost:5173 (proxies /api to :4000)
```

## Key design decisions (user must be able to explain these)
- Money is computed in **integer paise** (`server/src/utils/money.ts`); DB columns are `Decimal(12,2)`.
- GST, totals, balance and payment status are **always computed on the server**; the client only previews (`client/src/lib/gst.ts`).
- `Purchase.amountPaid` = SUM of linked `PURCHASE_PAYMENT` transactions — never written directly.
  `recalcPurchase()` runs in the same DB transaction and locks the row (`SELECT … FOR UPDATE`) to stop overpayment races.
- Creating a purchase can include an `initialPayment`, which is stored as a transaction.
- Every expense auto-creates one `EXPENSE` ledger transaction (1:1, cascade delete). Those entries are read-only in Transactions
  (edit via Expenses) and manual `EXPENSE` transactions are not allowed → no double counting.
- `INTERNAL_TRANSFER` and `ADVANCE` are recorded but excluded from expense totals on the dashboard.
- Vendor delete is blocked when purchases exist; purchase delete is blocked when payments exist (`onDelete: Restrict` + service checks).
- Duplicate GSTIN and duplicate (vendor, invoiceNumber) are checked in services with field-level 409 errors.
- Display IDs (EXP-0001, PUR-0001, VEN-0001, TXN-0001) are derived from the numeric id.
- GST slabs allowed: 0, 0.25, 3, 5, 12, 18, 28, 40 (12/28 kept for invoices before the Sept 2025 rate change).
- Dashboard "Total amount paid" = EXPENSE + PURCHASE_PAYMENT transactions; "Outstanding" = SUM(balanceDue).

## Status
- Backend: done and tested end-to-end against real PostgreSQL (seed, CRUD, payment flow, error cases).
- Frontend: done and tested in a browser (forms, validation, payment flow, delete guards, mobile layout).
- Screenshots: `docs/screenshots/`.

## Bugs found during testing (useful for the AI prompt log "corrections" section)
1. Duplicate invoice/GSTIN returned a vague "Duplicate value for value" → added explicit service checks.
2. Empty query params (`?from=`) caused validation 500s → server now treats empty params as absent.
3. Switching a vendor to Unregistered after typing a GSTIN blocked saving → form now clears GSTIN on status change.
4. ORM briefly switched to Drizzle; user asked to keep Prisma → reverted.

## Remaining work
- Docs written: `README.md`, `docs/ARCHITECTURE.md`, `docs/API.md`, `AI_PROMPT_LOG.md` (template)
- `AI_PROMPT_LOG.md` — the user fills in the **actual prompts** himself (assignment requires real prompts, in order)
- `server/prisma/migrations/20261212164700_init/` exists — include it in the submission
- Optional: root scripts to run both apps, lazy-load dashboard to shrink the bundle

## Known limitations (for ARCHITECTURE.md)
- No auth / multi-user (out of scope per assignment)
- Client and server Zod schemas are duplicated (not a shared package); dropdown options come from `GET /api/meta` via `client/src/hooks/useMeta.ts`
- Purchase/vendor dropdowns load the first 100 records
- No integration tests against the DB yet (only unit tests)
