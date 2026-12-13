# Expense & Purchase Management System

A full-stack TypeScript app for a small business to track **day-to-day expenses**, **vendor purchases (with GST)**,
**payments against those purchases**, and a single **transaction ledger** — with a dashboard that summarises it all.

| Dashboard | Purchases |
|---|---|
| ![Dashboard](docs/screenshots/dashboard.png) | ![Purchases](docs/screenshots/purchases.png) |

More screenshots: [`docs/screenshots/`](docs/screenshots/)

---

## Tech stack

| Layer | Tech |
|---|---|
| Backend | Node.js, Express 5, TypeScript, Prisma 6 (PostgreSQL), Zod 4 |
| Frontend | React 19, Vite, TypeScript, Tailwind CSS v4, TanStack Query, React Hook Form + Zod, Recharts, Sonner (toasts) |
| Tests | Vitest (money maths + validators) |

---

## Features

**Dashboard**
- Total expenses, total purchases, total amount paid, total outstanding, income
- GST paid on expenses / purchases
- Cash vs online (UPI/Bank/Card) expense split, GST vs non-GST purchases
- Expenses by category, purchases by payment status, 6-month expense/purchase trend
- Top 5 outstanding invoices
- Internal transfers and advances shown separately (not counted as expenses)

**Expenses**
- CRUD with category, payment mode, optional GST (rate picked from allowed slabs), bill reference
- GST amount and total computed on the server; live preview in the form
- Every expense automatically appears in the Transactions ledger
- Search, date range, category and payment-mode filters, pagination

**Vendors**
- CRUD with GSTIN validation (format + required for registered/composition vendors, forbidden for unregistered)
- Duplicate GSTIN blocked with a field-level error
- Delete blocked while the vendor has purchases

**Purchases**
- CRUD with vendor, invoice number, category, taxable amount, GST rate
- Invoice total, balance due and payment status (PAID / PARTIAL / UNPAID) computed on the server
- Optional initial payment while creating the purchase
- Purchase detail view with full payment history
- Duplicate invoice number for the same vendor blocked
- Delete blocked while payments exist; editing can't drop the total below what's already paid

**Transactions**
- Ledger of INCOME, EXPENSE, PURCHASE_PAYMENT, INTERNAL_TRANSFER, ADVANCE
- Purchase payments update the purchase's paid amount / balance / status atomically; overpayment is rejected
- Expense entries are read-only here (managed from the Expenses page)
- Search, date range, type and payment-mode filters

**General**
- Validation on both client and server, server errors mapped back onto form fields
- Toast notifications, confirm dialogs for deletes, loading / empty / error states
- Responsive layout (mobile sidebar)
- Human-readable IDs: `EXP-0001`, `PUR-0001`, `VEN-0001`, `TXN-0001`

---

## Getting started

### Prerequisites
- Node.js 20+
- PostgreSQL 14+ running locally (or a hosted Postgres URL)

### 1. Backend

```bash
cd server
npm install
cp .env.example .env          # then edit DATABASE_URL
npm run db:setup              # creates tables (migration "init") + loads seed data
npm run dev                   # API on http://localhost:4000/api
```

`.env` variables:

| Variable | Example | Purpose |
|---|---|---|
| `DATABASE_URL` | `postgresql://postgres:postgres@localhost:5432/expense_db` | Postgres connection |
| `PORT` | `4000` | API port |
| `CLIENT_ORIGIN` | `http://localhost:5173` | Allowed CORS origin |

Check it is up: `GET http://localhost:4000/api/health` → `{ "status": "ok" }`

### 2. Frontend

```bash
cd client
npm install
npm run dev                   # http://localhost:5173
```

Vite proxies `/api` to `http://localhost:4000`. If the API runs elsewhere, set `VITE_API_PROXY` (see `client/.env.example`).

### Seed data
`npm run db:setup` (or `npm run db:seed`) loads realistic sample data through the same service layer the API uses:
5 vendors, 15 expenses, 8 purchases (GST / non-GST; paid / partial / unpaid) and extra transactions
(follow-up payments, income, an internal transfer, an advance).

### Useful scripts (server)

| Script | What it does |
|---|---|
| `npm run dev` | Start API with hot reload (tsx) |
| `npm test` | Run unit tests (Vitest) |
| `npm run typecheck` | TypeScript check |
| `npm run build` / `npm start` | Compile to `dist/` and run |
| `npm run db:setup` | First-time migration + seed |
| `npm run db:seed` | Re-run seed |
| `npm run db:reset` | Drop everything, re-migrate, re-seed |
| `npm run db:migrate` | Apply committed migrations (production) |

---

## Project structure

```
expense-manager/
├── server/
│   ├── prisma/
│   │   ├── schema.prisma        # models, enums, relations, indexes
│   │   └── seed.ts              # sample data (uses services → same validation & maths)
│   ├── src/
│   │   ├── index.ts             # starts the HTTP server
│   │   ├── app.ts               # express app: CORS, JSON, routes, error handler
│   │   ├── routes/
│   │   │   ├── index.ts         # /health, /meta, /dashboard + resource routers
│   │   │   └── crud.ts          # generic list/get/create/update/delete router
│   │   ├── services/            # business logic per module + serializers
│   │   ├── validators/          # Zod schemas for bodies and query params
│   │   ├── middleware/
│   │   │   └── errorHandler.ts  # Zod / AppError / Prisma errors → JSON
│   │   ├── utils/
│   │   │   ├── money.ts         # integer-paise GST & payment maths
│   │   │   ├── format.ts        # display IDs, date helpers
│   │   │   └── errors.ts        # AppError helpers
│   │   └── lib/prisma.ts        # Prisma client
│   └── tests/                   # money.test.ts, validators.test.ts
├── client/
│   └── src/
│       ├── pages/               # Dashboard, Expenses, Purchases, Vendors, Transactions
│       ├── components/          # layout, forms, filters, ui primitives
│       ├── hooks/               # useResource (CRUD queries), useMeta (dropdown options from /api/meta)
│       └── lib/                 # api client, Zod schemas, GST preview, formatters
└── docs/
    ├── ARCHITECTURE.md          # design decisions & known limitations
    ├── API.md                   # endpoint reference
    └── screenshots/
```

---

## Documentation
- [Architecture & design decisions](docs/ARCHITECTURE.md)
- [API reference](docs/API.md)
- [AI prompt log](AI_PROMPT_LOG.md)
