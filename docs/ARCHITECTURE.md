# Architecture & Design Decisions

## Overview

```
┌──────────────────────────┐   /api (Vite dev proxy)   ┌──────────────────────────────┐        ┌────────────┐
│ React 19 client          │ ────────────────────────▶ │ Express 5 API                │ ─────▶ │ PostgreSQL │
│ TanStack Query, RHF+Zod  │ ◀──── JSON {data,meta} ── │ routes → validators → services│ Prisma │            │
└──────────────────────────┘                           └──────────────────────────────┘        └────────────┘
```

**Server layers**

| Layer | Folder | Responsibility |
|---|---|---|
| Routes | `src/routes/` | HTTP only. A generic `crudRouter()` builds list/get/create/update/delete for each resource, so every module behaves the same. |
| Validators | `src/validators/` | Zod schemas for request bodies and query strings. Parsing failures become `400 VALIDATION_ERROR` with per-field messages. |
| Services | `src/services/` | Business rules: GST maths, payment recalculation, duplicate checks, delete guards. All DB access lives here. |
| Serializers | `src/services/serializers.ts` | Convert Prisma rows to API shape: `Decimal` → number, `Date` → `YYYY-MM-DD`, display IDs. |
| Error handler | `src/middleware/errorHandler.ts` | One place that turns `ZodError`, `AppError` and Prisma errors (P2002/P2003/P2025) into a consistent JSON error. |

**Client** — one page per module (`src/pages/`), data fetching through TanStack Query hooks (`useResource.ts`), forms with
React Hook Form + Zod. Server field errors (`error.details`) are mapped back onto the matching form inputs (`lib/forms.ts`).

---

## Data model

```
Vendor 1 ──── * Purchase 1 ──── * Transaction (type = PURCHASE_PAYMENT)
                                      ▲
Expense 1 ──── 0..1 Transaction ──────┘ (type = EXPENSE, auto-created)
```

- `Vendor.gstin` is unique (nullable — unregistered vendors have none).
- `Purchase (vendorId, invoiceNumber)` is unique — the same vendor can't have two invoices with the same number,
  but two vendors can.
- `Transaction.expenseId` is unique → exactly one ledger entry per expense.
- Indexes on the date / category / type / purchaseId columns used by filters and the dashboard.

---

## Key decisions

### 1. Money in integer paise, stored as `Decimal(12,2)`
JavaScript floats can't represent money safely (`0.1 + 0.2 !== 0.3`). All calculations in `utils/money.ts` convert rupees
to integer paise, do the maths, and convert back. GST is rounded half-up to the nearest paisa:
`gst = round(base_paise × rate_bps / 10000)`. Database columns are `Decimal(12,2)`, never `Float`.

### 2. The server is the source of truth for every computed figure
GST amount, totals, balance due and payment status are **always** computed on the server — anything the client sends for
those fields is ignored. The client has a copy of the same formula (`client/src/lib/gst.ts`) only to show a live preview
while typing.

### 3. `Purchase.amountPaid` is derived, never written directly
`amountPaid = SUM(PURCHASE_PAYMENT transactions linked to the purchase)`. Every create / update / delete of a payment calls
`recalcPurchase()` **inside the same DB transaction**, which:
1. locks the purchase row with `SELECT … FOR UPDATE` (so two simultaneous payments can't both pass the check),
2. re-sums the payments,
3. rejects the change with `409` if payments would exceed the invoice total (the whole transaction rolls back),
4. writes `amountPaid`, `balanceDue`, `paymentStatus`.

This means the stored figures can never drift from the payment history. When a payment is moved from one purchase to
another, both purchases are recalculated.

### 4. Initial payment on purchase create
The purchase form can include an `initialPayment`. It is stored as a normal `PURCHASE_PAYMENT` transaction (not by setting
`amountPaid`), so it shows up in the payment history and follows rule 3.

### 5. Expenses ↔ ledger: no double counting
Every expense auto-creates one `EXPENSE` transaction (1:1, `onDelete: Cascade`, kept in sync on update via upsert).
That keeps the Transactions page a complete ledger of money out. To avoid double counting:
- those entries are **read-only** in Transactions (`readOnly: true` in the API; edit/delete returns `409`),
- manual `EXPENSE` transactions can't be created — the Transactions form only allows INCOME, PURCHASE_PAYMENT,
  INTERNAL_TRANSFER and ADVANCE.

### 6. Internal transfers and advances are not expenses
They are recorded in the ledger (money did move) but excluded from expense totals. The dashboard reports them separately
under "non-expense outflows".

### 7. Dashboard definitions
| Figure | Definition |
|---|---|
| Total expenses | `SUM(expense.totalAmount)` (incl. GST) |
| Total purchases | `SUM(purchase.invoiceTotal)` (incl. GST) |
| Total amount paid | `SUM(transactions of type EXPENSE + PURCHASE_PAYMENT)` |
| Total outstanding | `SUM(purchase.balanceDue)` |
| Cash vs online | Expenses grouped by payment mode; online = UPI + BANK + CARD |
| Monthly trend | Last 6 months, generated with `generate_series` so empty months show as 0 |

All figures are aggregated in PostgreSQL (`aggregate` / `groupBy` / one raw SQL query) and run in parallel.

### 8. Referential safety
- Vendor delete is blocked while it has purchases.
- Purchase delete is blocked while it has payments.
- Enforced twice: a service check that returns a clear `409` message, and `onDelete: Restrict` in the schema as a backstop.
- Editing a purchase so that the new total is below the amount already paid is rejected.

### 9. Duplicate checks with field-level errors
Duplicate GSTIN and duplicate `(vendor, invoiceNumber)` are checked explicitly in the services and returned as
`409 DUPLICATE` with `details: { gstin: [...] }` / `details: { invoiceNumber: [...] }`, so the form highlights the exact
field. The DB unique constraints remain as a safety net for races (Prisma `P2002` is also mapped to a friendly message).

### 10. Display IDs
`EXP-0001`, `PUR-0001`, `VEN-0001`, `TXN-0001` are derived from the numeric primary key in the serializer. No extra column,
no sequence to keep in sync.

### 11. GST slabs
Allowed rates: `0, 0.25, 3, 5, 12, 18, 28, 40`. The 12% and 28% slabs are kept so invoices dated before the
September 2025 GST rate change can still be entered. All dropdown options (GST rates, categories, payment modes, …) are served by `GET /api/meta` and the client renders its dropdowns from that response (`client/src/hooks/useMeta.ts`), so adding a slab or category on the server shows up in every form without a frontend change. The client keeps a fallback copy only for the moment before `/meta` has loaded.

### 12. Validation rules worth noting
- Dates are `YYYY-MM-DD`, must be real dates and not in the future.
- Amounts are positive, max 2 decimal places.
- GSTIN: 15-character format check; required for REGISTERED / COMPOSITION, forbidden for UNREGISTERED.
- Expense with `gstApplicable = true` must have a non-zero rate.
- `PURCHASE_PAYMENT` must reference a purchase; other types must not.
- Empty query params (`?from=`) are treated as absent instead of failing validation.
- Dates are stored as Postgres `DATE` and parsed at UTC midnight to avoid timezone drift.

---

## Testing
- `server/tests/money.test.ts` — paise conversion, GST rounding, totals, payment status, overpayment guard.
- `server/tests/validators.test.ts` — GSTIN rules, GST-applicable rule, purchase payment reference rules, date/amount rules.
- Manually tested end-to-end against a real PostgreSQL database (seed, CRUD, payment flow, error cases) and in the browser
  (forms, validation, payment flow, delete guards, mobile layout).

---

## Known limitations / future work
- **No authentication or multi-user support** — out of scope for the assignment.
- **Client and server Zod schemas are duplicated** rather than shared from a common package (dropdown options already come from `GET /api/meta`); a monorepo workspace
  package would remove the duplication.
- **Vendor / purchase dropdowns load the first 100 records**; a searchable async select would be needed at scale.
- **No integration tests against the database yet** — only unit tests. The next step would be Supertest tests against a
  throwaway Postgres (e.g. Testcontainers) covering the payment flow and delete guards.
- No soft delete / audit trail — deleted records are gone.
- Single currency (INR); no CSV/PDF export.
- The dashboard bundle (Recharts) is not lazy-loaded yet.
