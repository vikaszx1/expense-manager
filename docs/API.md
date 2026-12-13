# API Reference

Base URL: `http://localhost:4000/api` · All bodies are JSON · Dates are `YYYY-MM-DD` · Amounts are numbers in rupees (max 2 decimals).

## Response format

**Single record**
```json
{ "data": { ... }, "message": "Expense created successfully" }
```

**List (paginated)**
```json
{
  "data": [ ... ],
  "meta": { "page": 1, "pageSize": 20, "total": 15, "totalPages": 1 }
}
```

**Error**
```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Please fix the highlighted fields",
    "details": { "gstin": ["GSTIN is required for GST-registered vendors"] }
  }
}
```

| Status | `code` | When |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Body / query / id failed Zod validation (`details` = field → messages) |
| 400 | `BAD_REQUEST` | Referenced vendor / purchase does not exist, initial payment > invoice total |
| 400 | `BAD_JSON` | Body is not valid JSON |
| 404 | `NOT_FOUND` | Record or route not found |
| 409 | `DUPLICATE` | Duplicate GSTIN or duplicate invoice number for the same vendor |
| 409 | `CONFLICT` | Delete guard, overpayment, editing an auto-created expense entry, total below amount paid |
| 409 | `IN_USE` | DB foreign-key restriction (backstop) |
| 500 | `INTERNAL_ERROR` | Unexpected error |

## Common list query params
Every `GET /<resource>` accepts:

| Param | Default | Notes |
|---|---|---|
| `page` | 1 | ≥ 1 |
| `pageSize` | 20 | 1–100 |
| `search` | – | Case-insensitive text search (fields listed per resource) |
| `from`, `to` | – | Date range, inclusive (not used by vendors) |

Empty values (e.g. `?from=`) are ignored.

---

## Utility

### `GET /health`
`{ "status": "ok" }`

### `GET /meta`
All dropdown options in one response. The React client builds every dropdown from this (`useMeta` hook), so the lists live only on the server. `manualTransactionTypes` = the types a user may create by hand (EXPENSE entries come from the Expenses module).
```json
{
  "data": {
    "expenseCategories": ["RENT", "ELECTRICITY", "INTERNET", "TRAVEL", "STATIONERY", "MAINTENANCE", "EMPLOYEE_EXPENSES", "MISCELLANEOUS"],
    "purchaseCategories": ["OFFICE_EQUIPMENT", "IT_HARDWARE", "SOFTWARE", "FURNITURE", "SUPPLIES", "SERVICES", "OTHER"],
    "paymentModes": ["CASH", "UPI", "BANK", "CARD"],
    "transactionTypes": ["INCOME", "EXPENSE", "PURCHASE_PAYMENT", "INTERNAL_TRANSFER", "ADVANCE"],
    "manualTransactionTypes": ["INCOME", "PURCHASE_PAYMENT", "INTERNAL_TRANSFER", "ADVANCE"],
    "gstRates": [0, 0.25, 3, 5, 12, 18, 28, 40],
    "registrationStatuses": ["REGISTERED", "UNREGISTERED", "COMPOSITION"]
  }
}
```

### `GET /dashboard`
```json
{
  "data": {
    "summary": {
      "totalExpenses": 0, "totalPurchases": 0, "totalPaid": 0, "totalOutstanding": 0, "totalIncome": 0,
      "expenseCount": 0, "purchaseCount": 0, "gstPaidOnExpenses": 0, "gstPaidOnPurchases": 0
    },
    "paidBreakdown": { "expenses": 0, "purchasePayments": 0 },
    "nonExpenseOutflows": { "internalTransfers": 0, "advances": 0 },
    "expensesByMode": { "cash": 0, "online": 0, "byMode": [{ "mode": "UPI", "amount": 0, "count": 0 }] },
    "purchasesByGst": { "gst": { "count": 0, "amount": 0, "gstAmount": 0 }, "nonGst": { "count": 0, "amount": 0 } },
    "expensesByCategory": [{ "category": "RENT", "amount": 0, "count": 0 }],
    "purchasesByStatus": [{ "status": "PARTIAL", "count": 0, "invoiceTotal": 0, "balanceDue": 0 }],
    "monthlyTrend": [{ "month": "2026-07", "expenses": 0, "purchases": 0 }],
    "topOutstanding": [{ "id": 1, "invoiceNumber": "INV-1", "vendorName": "…", "balanceDue": 0, "paymentStatus": "UNPAID" }]
  }
}
```
`totalPaid` = EXPENSE + PURCHASE_PAYMENT transactions. `totalOutstanding` = SUM(balanceDue). `monthlyTrend` covers the last 6 months.

---

## Vendors — `/vendors`

| Method | Path | Description |
|---|---|---|
| GET | `/vendors` | List (search: name, GSTIN, contact number). Sorted by name. |
| GET | `/vendors/:id` | Get one |
| POST | `/vendors` | Create |
| PUT | `/vendors/:id` | Update |
| DELETE | `/vendors/:id` | Delete — `409` if the vendor has purchases |

**Body**
```json
{
  "name": "Sharma Office Supplies",
  "contactNumber": "9876543210",
  "gstin": "27AAPFU0939F1ZV",
  "registrationStatus": "REGISTERED",
  "address": "12 MG Road, Pune"
}
```
Rules: `contactNumber` = 10-digit mobile (starts 6–9) or landline with STD code (starts with 0).
`gstin` required for `REGISTERED` / `COMPOSITION`, must be empty for `UNREGISTERED`; unique across vendors.

**Response item**: `id`, `vendorId` (`VEN-0001`), `name`, `contactNumber`, `gstin`, `registrationStatus`, `address`, `purchaseCount`, `createdAt`, `updatedAt`.

---

## Expenses — `/expenses`

| Method | Path | Description |
|---|---|---|
| GET | `/expenses` | List. Filters: `category`, `paymentMode`, `from`, `to`; search: description, bill reference |
| GET | `/expenses/:id` | Get one |
| POST | `/expenses` | Create (also creates the EXPENSE ledger transaction) |
| PUT | `/expenses/:id` | Update (ledger transaction is updated too) |
| DELETE | `/expenses/:id` | Delete (ledger transaction is deleted too) |

**Body**
```json
{
  "date": "2026-11-05",
  "description": "Office broadband - November",
  "category": "INTERNET",
  "amount": 1000,
  "paymentMode": "UPI",
  "gstApplicable": true,
  "gstRate": 18,
  "billReference": "AIR-11-2026"
}
```
Rules: `gstRate` must be a non-zero allowed slab when `gstApplicable` is true (ignored otherwise).
`gstAmount` and `totalAmount` are computed by the server.

**Response item**: `id`, `expenseId` (`EXP-0001`), `date`, `description`, `category`, `amount`, `paymentMode`,
`gstApplicable`, `gstRate`, `gstAmount` (180), `totalAmount` (1180), `billReference`, `createdAt`, `updatedAt`.

---

## Purchases — `/purchases`

| Method | Path | Description |
|---|---|---|
| GET | `/purchases` | List. Filters: `vendorId`, `paymentStatus` (`PAID`/`PARTIAL`/`UNPAID`), `gst` (`GST`/`NON_GST`), `from`, `to`; search: invoice number, vendor name |
| GET | `/purchases/:id` | Get one **with `payments`** (its PURCHASE_PAYMENT transactions) |
| POST | `/purchases` | Create, optionally with an initial payment |
| PUT | `/purchases/:id` | Update — `409` if the new invoice total is below the amount already paid |
| DELETE | `/purchases/:id` | Delete — `409` if any payments are recorded |

**Create body**
```json
{
  "purchaseDate": "2026-11-10",
  "vendorId": 1,
  "invoiceNumber": "INV-2026-114",
  "category": "IT_HARDWARE",
  "taxableAmount": 50000,
  "gstRate": 18,
  "initialPayment": { "amount": 20000, "paymentMode": "BANK", "date": "2026-11-10" }
}
```
`initialPayment` is optional (`date` defaults to `purchaseDate`) and must not exceed the invoice total.
The update body is the same without `initialPayment`. `(vendorId, invoiceNumber)` must be unique.

**Response item**: `id`, `purchaseId` (`PUR-0001`), `purchaseDate`, `vendorId`, `vendorName`, `invoiceNumber`, `category`,
`taxableAmount`, `gstRate`, `gstAmount` (9000), `invoiceTotal` (59000), `amountPaid` (20000), `balanceDue` (39000),
`paymentStatus` (`PARTIAL`), `createdAt`, `updatedAt` — plus `payments: Transaction[]` on `GET /purchases/:id`.

---

## Transactions — `/transactions`

| Method | Path | Description |
|---|---|---|
| GET | `/transactions` | List. Filters: `type`, `paymentMode`, `purchaseId`, `from`, `to`; search: description, remarks |
| GET | `/transactions/:id` | Get one |
| POST | `/transactions` | Create |
| PUT | `/transactions/:id` | Update — `409` for entries created from an expense |
| DELETE | `/transactions/:id` | Delete — `409` for entries created from an expense |

**Body**
```json
{
  "date": "2026-11-20",
  "type": "PURCHASE_PAYMENT",
  "description": "Second instalment for INV-2026-114",
  "purchaseId": 1,
  "paymentMode": "UPI",
  "amount": 15000,
  "remarks": "UTR 1234567890"
}
```
Rules:
- `type` ∈ `INCOME`, `PURCHASE_PAYMENT`, `INTERNAL_TRANSFER`, `ADVANCE` (EXPENSE entries come only from the Expenses module).
- `PURCHASE_PAYMENT` requires `purchaseId`; other types must not send one.
- A payment that would push the purchase's total paid above its invoice total is rejected with `409` and nothing is saved.
- Creating, editing or deleting a payment recalculates the purchase's `amountPaid`, `balanceDue` and `paymentStatus`.

**Response item**: `id`, `transactionId` (`TXN-0001`), `date`, `type`, `description`, `reference` (`PUR-0001` / `EXP-0001` / null),
`purchaseId`, `expenseId`, `paymentMode`, `amount`, `remarks`, `readOnly` (true for expense entries), `createdAt`, `updatedAt`.

---

## Example error responses

Duplicate invoice:
```http
POST /api/purchases → 409
{ "error": { "code": "DUPLICATE", "message": "Invoice INV-2026-114 is already recorded for this vendor",
             "details": { "invoiceNumber": ["Duplicate invoice number for this vendor"] } } }
```

Overpayment:
```http
POST /api/transactions → 409
{ "error": { "code": "CONFLICT",
             "message": "Payments (₹60000.00) would exceed the invoice total (₹59000.00) of this purchase" } }
```

Vendor with purchases:
```http
DELETE /api/vendors/1 → 409
{ "error": { "code": "CONFLICT",
             "message": "Cannot delete \"Sharma Office Supplies\": 2 purchase(s) are linked to this vendor. Delete or reassign them first." } }
```
