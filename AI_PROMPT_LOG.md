# AI Prompt Log

**Tool used:** Claude Code (Claude, Anthropic)

## 1. Planning

### Prompt 1
```
I have a project related to an Expense & Purchase Management System with these modules: Dashboard, Expenses,
Purchases, Vendors and Transactions. Here are the requirements:
"C:\Users\VICTUS\Downloads\Junior Full-Stack TypeScript Developer - Assignment.pdf"
Before writing any code, suggest a tech stack and a folder structure, and list the main business rules you see in the
requirements. I want Node + Express + TypeScript for the backend, React + TypeScript for the frontend and PostgreSQL.

Note:- Whatever i write i mean all my prompt should be track and in proper format save them in a log file and outcome jo bhi aaye usse write them under that.
```
**Outcome:** Separate `server/` and `client/` folders; business rules listed (server-side GST, payment status, delete rules).

### Prompt 2
```
Use Prisma as the ORM. For the frontend use React, Vite, Tailwind, TanStack Query and Recharts.
Keep server and client as two separate folders.
```
**Outcome:** Stack fixed: Express 5 + Prisma 6 + Zod on the server; React 19 + Vite + Tailwind v4 + TanStack Query + Recharts on the client.

---

## 2. Database

### Prompt 3
```
Write the Prisma schema. Models: Vendor, Expense, Purchase, Transaction.
- Vendor: name, contact number, GSTIN (optional but unique), registration status (registered / unregistered / composition), address.
- Expense: date, description, category, amount, payment mode, GST applicable, GST rate, GST amount, total, bill reference.
- Purchase: date, vendor, invoice number, category, taxable amount, GST rate, GST amount, invoice total, amount paid,
  balance due, payment status (paid / partial / unpaid). The same vendor should not be able to repeat an invoice number.
- Transaction: date, type (income, expense, purchase payment, internal transfer, advance), description, payment mode,
  amount, remarks, and an optional link to a purchase or an expense.
- A vendor with purchases must not be deletable.
- Add indexes for the columns we will filter on.
- All money columns must be Decimal(12,2), never Float.
```
**Outcome:** `server/prisma/schema.prisma` — enums for categories / modes / types, `@@unique([vendorId, invoiceNumber])`,
`onDelete: Restrict` on vendor → purchase, indexes on date / category / type / purchaseId.

### Prompt 4
```
Each expense should have exactly one ledger entry in Transactions. If the expense is deleted, its transaction should be deleted too.
Update the schema for that.
```
**Outcome:** `Transaction.expenseId` is `@unique` (one-to-one) with `onDelete: Cascade`.

### Prompt 5
```
Write a seed script with realistic Indian sample data: 5 vendors (some GST registered, one unregistered, one composition),
around 15 expenses across categories, and 8 purchases covering paid, partially paid and unpaid, GST and non-GST.
The seed should go through the same service functions as the API so the totals are calculated the same way.
```
**Outcome:** `server/prisma/seed.ts` — truncates and resets IDs, then creates data through the services (same validation and GST maths).

---

## 3. Backend

### Prompt 6
```
Set up the Express backend with a clean structure: routes -> Zod validators -> services -> Prisma.
I don't want to repeat the same CRUD code 4 times, so make a reusable router for list / get / create / update / delete.
Lists need pagination (max 100 per page), search and a from/to date filter.
Use one response format for lists and for errors.
Add a central error handler that turns Zod errors into field-wise 400 errors.
```
**Outcome:** `routes/crud.ts` (generic router), `{ data, meta }` / `{ error: { code, message, details } }`,
`middleware/errorHandler.ts` (Zod → 400, AppError, Prisma P2002/P2003/P2025).

### Prompt 7
```
Write the GST and money calculations. For an expense, calculate the GST amount and the total. For a purchase, calculate
GST, invoice total, balance due and payment status (paid / partial / unpaid). Allowed GST rates: 0, 5, 12, 18, 28.
Write Vitest unit tests for these functions.
```

> **Issue found:** an expense of ₹1,500.25 at 18% showed GST ₹270.05 but a total of ₹1,770.29 — it should be ₹1,770.30.
> The maths was done directly in rupees (floating point), the same kind of problem as 0.1 + 0.2 = 0.30000000000000004.

### Prompt 7 — Correction 1 (floating point)
```
There is a rounding bug. For an expense of 1500.25 with 18% GST, the GST shows 270.05 but the total shows 1770.29,
so amount + GST does not equal the total. I think it's a floating point problem. Do all money maths in integer paise
(multiply by 100, calculate, then convert back to rupees only at the end), and round GST to the nearest paisa.
Add a unit test for this exact case and for 0.1 + 0.2.
```
**Outcome:** `server/utils/money.ts` works in integer paise; tests in `server/tests/money.test.ts` cover 1500.25 @ 18% and 0.1 + 0.2.

> **Issue found:** the GST dropdown had no 0.25%, 3% or 40%, which are valid slabs after the September 2025 GST change.

### Prompt 7 — Correction 2 (GST slabs)
```
The GST rates are outdated. After the September 2025 GST change the slabs are 0, 0.25, 3, 5, 18 and 40.
Add 0.25, 3 and 40, but keep 12 and 28 as well, because older invoices from before the change still use them.
Update both the server validation and the frontend dropdowns.
```
**Outcome:** Allowed rates `0, 0.25, 3, 5, 12, 18, 28, 40`.

### Prompt 8
```
GST, totals, balance and payment status must always be calculated on the server. Ignore any of these values if the
client sends them.
```
**Outcome:** Services compute every derived figure; the client only shows a preview (`client/src/lib/gst.ts`).

### Prompt 9
```
Now the payment logic. When a PURCHASE_PAYMENT transaction is added for a purchase, update that purchase's amount paid,
balance due and payment status. A payment should not be more than the remaining balance.
```

> **Issue found:** after paying ₹5,000 on an ₹11,800 purchase and then deleting (or editing) that payment, the purchase
> still showed Paid ₹5,000 / Partial. Amount paid was only updated when a payment was added.

### Prompt 9 — Correction 1 (amount paid out of sync)
```
Bug: if I delete or edit a payment, the purchase still shows the old amount paid and status. For example I paid 5000
on an 11800 purchase, then deleted that payment, and the purchase still says paid 5000, partial.
Don't keep adding to amount paid. A purchase's amount paid should never be saved directly: it should always be the sum
of the PURCHASE_PAYMENT transactions linked to it. Recalculate it whenever a payment is added, edited or deleted, and do
the recalculation in the same database transaction as the payment change, so if it fails nothing is saved.
If a payment is moved to a different purchase, recalculate both purchases.
```
**Outcome:** `recalcPurchase()` in `purchase.service.ts`, called inside the same `prisma.$transaction` for create / update / delete.

> **Question while reviewing:** the overpayment check reads the balance and then saves. If two payments arrive at the
> same moment, could both read the old balance and both pass?

### Prompt 9 — Correction 2 (two payments at the same time)
```
What happens if two payments for the same purchase are saved at the same moment? For example the balance is 6800 and two
people each record 6800 at the same time. Both requests might read the old total and both pass the check, so the
purchase ends up overpaid. Please lock the purchase row while recalculating so the second request
waits for the first one. If a payment would make the total paid more than the invoice total, return a error with a
clear message and roll back so nothing is saved.
```
**Outcome:** `SELECT … FOR UPDATE` on the purchase row; overpayment → `409` and the whole transaction rolls back.

### Prompt 10
```
When I create a purchase I want to optionally record an initial payment at the same time. Store it as a normal
purchase payment transaction, not by setting amount paid.
```
**Outcome:** `initialPayment` on purchase create → stored as a `PURCHASE_PAYMENT` transaction, then `recalcPurchase()`.

### Prompt 11
```
Every expense should automatically create its expense transaction, and update it when the expense changes.
To avoid counting the same money twice: those entries should be read-only on the Transactions page, and the user
should not be able to create an expense transaction manually.
```
**Outcome:** Nested create / upsert in `expense.service.ts`; edit/delete of those entries → `409`; EXPENSE not allowed in the transaction form.

### Prompt 12
```
Validation rules: dates in YYYY-MM-DD and not in the future, amounts positive with max 2 decimals, GSTIN format check,
GSTIN required for registered and composition vendors and not allowed for unregistered ones, a GST rate required when
GST is applicable, and a purchase payment must point to a purchase.
Block deleting a purchase that has payments, and block editing a purchase so its total goes below what is already paid.
```
**Outcome:** Zod schemas in `server/src/validators/`; delete / edit guards in the services return `409` with clear messages.

### Prompt 13
```
Build the dashboard API. All figures should be calculated in PostgreSQL, not by looping in JavaScript:
total expenses, total purchases, total paid (expense + purchase payment transactions), outstanding (sum of balance due),
cash vs online expenses, GST vs non-GST purchases, expenses by category, purchases by status, a 6 month trend where
empty months show 0, and the top 5 outstanding invoices.
```
**Outcome:** `dashboard.service.ts` — `aggregate` / `groupBy` plus one raw SQL query with `generate_series` for the trend.

### Prompt 14
```
Internal transfers and advances should not count as expenses.
```
**Outcome:** Shown separately on the dashboard ("non-expense outflows"), excluded from expense totals.

### Prompt 15
```
Also add a /meta endpoint that returns all the dropdown options (categories, payment modes, GST rates), so the
frontend doesn't have to hard-code them.
```

> **Issue found (while reviewing the docs):** `/meta` existed but the frontend never called it — all dropdowns were
> hard-coded in `client/src/lib/schemas.ts`, so the lists lived in two places.

### Prompt 15 — Correction (frontend not using /meta)
```
The /meta endpoint exists but the frontend never calls it. All the dropdown options are still hard-coded in
frontend, so the list lives in two places. Make the frontend load the options from /api/meta
(fetch once and cache it) and build every dropdown, in the forms and the filters, from that response.
Keep the local list only as a fallback until /meta has loaded, so dropdowns are never empty. and the transaction form should not offer EXPENSE, so add the list of manual transaction types to /meta too.
```
**Outcome:** `client/src/hooks/useMeta.ts`; all 13 dropdowns built from `/api/meta`; `manualTransactionTypes` added to `/meta`.

---

## 4. Frontend

### Prompt 16
```
Create the React frontend with a sidebar layout and 5 pages: Dashboard, Expenses, Purchases, Vendors, Transactions.
Put all API calls in one place and make reusable TanStack Query hooks for list, get, save and delete that show success
and error toasts. After any save, refresh the data, because a payment changes the purchase, the transactions and the
dashboard together.
```
**Outcome:** `lib/api.ts`, `hooks/useResource.ts` (invalidates all queries after a write), Sonner toasts, Vite proxy for `/api`.

### Prompt 17
```
Build the list pages with tables, search, filters (date range, category, payment mode, vendor, status, GST / non-GST),
pagination, and loading, empty and error states. Show IDs like EXP-0001 and PUR-0001.
```
**Outcome:** List pages with filter bar and pagination; display IDs come from the server.

### Prompt 18
```
Build the forms. Show a live preview of GST and total while typing. If the server returns
field errors, show them under the right field, and ask for confirmation before any delete.
```
**Outcome:** `lib/schemas.ts`, `lib/forms.ts` (maps `error.details` to `setError`), confirm dialogs.

### Prompt 19
```
Add a purchase detail view that shows the payment history, and a way to record a payment directly from there.
```
**Outcome:** Purchase detail dialog with payment history and "record payment".

### Prompt 20
```
Build the dashboard page: summary cards, a 6 month expenses vs purchases bar chart, expenses by category, cash vs online,
GST vs non-GST, and the top outstanding invoices. Make the whole app work on mobile too means responsiveness checking.
```
**Outcome:** `DashboardPage.tsx` with Recharts; sidebar collapses to a top bar on mobile.

---

## 5. Testing & bug fixes

### Prompt 21
```
I tested adding the same invoice number twice for one vendor, and the error just says "Duplicate value for value".
Same thing for a duplicate GSTIN. I want a clear message, shown on the exact field.
```
**Outcome:** Explicit checks in the services → `409 DUPLICATE` with `details: { invoiceNumber / gstin }`.

### Prompt 22
```
When I clear a filter the URL becomes ?from= and the server gives a 500 error. Empty query params should be ignored.
```
**Outcome:** `optionalParam` helper treats empty params as absent.

### Prompt 23
```
In the vendor form, if I type a GSTIN and then switch the status to Unregistered, I can't save anymore. What's the
solution for it i thing we should clear the GSTIN when the status changes to Unregistered.
```
**Outcome:** The form clears GSTIN when the status changes to Unregistered.

### Prompt 24
```
You changed the ORM to Drizzle. I asked for Prisma, please revert to Prisma.
```
**Outcome:** Reverted to Prisma.

### Prompt 25
```
Test everything end to end against a real PostgreSQL database: seed, CRUD, the payment flow and the error cases.
Then test the UI in the browser, including mobile, and save screenshots in docs/screenshots.
```
**Outcome:** Tested against PostgreSQL and in the browser; screenshots in `docs/screenshots/`.

---

## 6. Local setup issues

- PostgreSQL install: Stack Builder showed an SSL error while installing an extra tool (PEM). PostgreSQL itself was
  already running, so I skipped the extra tool.
- `npm run db:setup` failed with "Environment variable not found: DATABASE_URL" — I had put the connection string in
  `.env.example` instead of `.env`. Created `.env`, and put the placeholder back in `.env.example` so my password isn't committed.

---

## 7. Testing session

### Prompt 26
```
ab mujhe ek flow diagram do is application ko test karne ke liye normal user pahel kya create karega
```
**Outcome:** A test order: Vendor → Purchase (+ initial payment) → Payment → Expense → Internal transfer → Dashboard check → delete guards.

### Prompt 27
```
sabkuch same kiya fir number different aana sahi hai i think there's some bug re-check
```
**Outcome:** Dashboard "Total paid" and "Outstanding" were both off by ₹6,800 — exactly the balance of my test purchase.
Its payment history showed only the ₹5,000 payment; the ₹6,800 payment had not been saved. Not a bug — the calculation
was right for the data in the database. After recording the payment, all figures matched.

### Prompt 28
```
ho gaya ab numbers match kar rahe hain, but pahle kyu match nahi hue actual reason explain
```
**Outcome:** When I first tried ₹10,000 (more than the balance) the server returned `409`, the form stayed open, and the
₹6,800 payment was never saved. This also confirmed that a rejected payment leaves no partial record (the DB transaction rolls back).

### Prompt 29
```
kuch item lock kyu hai na edit kar sakte na delete
```
(with a screenshot of the Transactions page, where some rows show a lock icon instead of edit / delete)

**Outcome:** Only the **Expense** type rows are locked. Those ledger entries are created automatically when an expense
is added on the Expenses page (e.g. EXP-0016 → TXN-0030). They are read-only so the expense and its transaction can't
go out of sync (double counting or a mismatch on the dashboard). To change one, edit or delete the expense on the
Expenses page: the transaction is updated, or deleted (cascade), automatically. Purchase payments, transfers and income
stay editable.

### Prompt 30
```
kyu dono jagha se edit hone par wo dono jagah par update hona chiaye na
```
**Outcome:** Two-way sync is possible, but it was kept one-way on purpose:
1. **The transaction has less information than the expense.** It only has the total; the expense has the base amount,
   GST rate and category. If someone changed the transaction from ₹1,180 to ₹2,000, the system would have to guess how
   to split it into base + GST, and guessing is wrong for money data.
2. **A type change has no sensible result.** If the transaction were changed from Expense to Income, there is no good
   answer for what should happen to the expense.
3. **One source of truth.** The expense is the real record and the transaction is a mirror of it. Data only flows from
   the expense to the transaction, so the two can never become two different versions.

A possible improvement: show an **Edit** button on those rows that opens the matching expense form, so the user can edit
from the Transactions page while the change is still saved on the expense.

---

## Corrections — where the AI got it wrong and I fixed / redirected it

| # | Problem | How it was caught | Fix |
|---|---|---|---|
| 1 | Money maths in floating point (₹1,500.25 @ 18% → total off by 1 paisa) | Testing an expense | All maths in integer paise + unit test (Prompt 7 — Correction 1) |
| 2 | Amount paid not updated when a payment was edited / deleted | Testing the payment flow | Amount paid = SUM of payments, recalculated in the same DB transaction (Prompt 9 — Correction 1) |
| 3 | Possible overpayment when two payments arrive together | Reviewing the code | Row lock (`FOR UPDATE`) + rollback (Prompt 9 — Correction 2) |
| 4 | `/meta` endpoint existed but the frontend hard-coded all dropdowns | Reviewing the docs | Dropdowns loaded from `/api/meta` (Prompt 15 — Correction) |
| 5 | Duplicate invoice number / GSTIN returned a vague `"Duplicate value for value"` error | Testing the duplicate case in the UI | Explicit duplicate checks → clear `409` with a field-level error |
| 6 | Empty query params like `?from=` caused a validation `500` | Clearing a filter in the UI | Empty query params treated as absent (`optionalParam` helper) |
| 7 | Switching a vendor to *Unregistered* after typing a GSTIN blocked saving | Manual form testing | Form clears the GSTIN when status changes to Unregistered |
| 8 | ORM was switched to Drizzle without being asked | Reviewing the generated code | Asked to keep **Prisma** → reverted |

---
