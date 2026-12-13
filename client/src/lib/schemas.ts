/**
 * Client-side validation. Mirrors server/src/validators/* so users get
 * instant feedback; the server re-validates everything regardless.
 */
import { z } from 'zod';
import { todayISO } from './format';

// Fallback option lists, used only until GET /api/meta has loaded (see hooks/useMeta.ts).
// The server's /meta response is what the dropdowns actually show, and the server
// validates the chosen value, so these lists are never the source of truth.
export const PAYMENT_MODES = ['CASH', 'UPI', 'BANK', 'CARD'] as const;
export const GST_RATES = [0, 0.25, 3, 5, 12, 18, 28, 40] as const;
export const EXPENSE_CATEGORIES = [
  'RENT', 'ELECTRICITY', 'INTERNET', 'TRAVEL', 'STATIONERY', 'MAINTENANCE', 'EMPLOYEE_EXPENSES', 'MISCELLANEOUS',
] as const;
export const PURCHASE_CATEGORIES = [
  'OFFICE_EQUIPMENT', 'IT_HARDWARE', 'SOFTWARE', 'FURNITURE', 'SUPPLIES', 'SERVICES', 'OTHER',
] as const;
export const REGISTRATION_STATUSES = ['REGISTERED', 'UNREGISTERED', 'COMPOSITION'] as const;
export const MANUAL_TRANSACTION_TYPES = ['INCOME', 'PURCHASE_PAYMENT', 'INTERNAL_TRANSFER', 'ADVANCE'] as const;
export const TRANSACTION_TYPES = ['INCOME', 'EXPENSE', 'PURCHASE_PAYMENT', 'INTERNAL_TRANSFER', 'ADVANCE'] as const;

/** A value picked from a dropdown. Which values are allowed is checked by the server. */
const choice = (message: string) => z.string({ error: message }).min(1, message);

const date = z
  .string()
  .min(1, 'Date is required')
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid date')
  .refine((d) => d <= todayISO(), 'Date cannot be in the future');

const money = (label: string) =>
  z.coerce
    .number({ error: `${label} must be a number` })
    .positive(`${label} must be greater than 0`)
    .max(99_999_999.99, `${label} is too large`)
    .refine((v) => Math.abs(Math.round(v * 100) - v * 100) < 1e-6, 'Max 2 decimal places');

// A disabled <select> submits undefined/NaN - treat that as 0% (no GST).
const rate = z.preprocess(
  (v) => (v === undefined || v === '' || (typeof v === 'number' && Number.isNaN(v)) ? 0 : v),
  z.coerce.number({ error: 'Select a valid GST rate' }).min(0, 'Select a valid GST rate'),
);

export const vendorFormSchema = z
  .object({
    name: z.string().trim().min(2, 'Vendor name is required'),
    contactNumber: z
      .string()
      .trim()
      .regex(/^[6-9]\d{9}$|^0\d{9,11}$/, 'Enter a 10-digit mobile or landline with STD code'),
    // undefined when the input is disabled (unregistered vendor)
    gstin: z.string().trim().toUpperCase().optional().transform((v) => v ?? ''),
    registrationStatus: choice('Select a registration status'),
    address: z.string().trim().min(5, 'Address is required'),
  })
  .superRefine((v, ctx) => {
    if (v.gstin && !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(v.gstin)) {
      ctx.addIssue({ code: 'custom', path: ['gstin'], message: 'Invalid GSTIN (15 characters, e.g. 27AAPFU0939F1ZV)' });
    }
    if (v.registrationStatus !== 'UNREGISTERED' && !v.gstin) {
      ctx.addIssue({ code: 'custom', path: ['gstin'], message: 'GSTIN is required for GST-registered vendors' });
    }
    if (v.registrationStatus === 'UNREGISTERED' && v.gstin) {
      ctx.addIssue({ code: 'custom', path: ['gstin'], message: 'Unregistered vendors cannot have a GSTIN' });
    }
  });

export const expenseFormSchema = z
  .object({
    date,
    description: z.string().trim().min(3, 'Description is required'),
    category: choice('Select a category'),
    amount: money('Amount'),
    paymentMode: choice('Select a payment mode'),
    gstApplicable: z.boolean(),
    gstRate: rate,
    billReference: z.string().trim().max(50),
  })
  .superRefine((v, ctx) => {
    if (v.gstApplicable && v.gstRate === 0) {
      ctx.addIssue({ code: 'custom', path: ['gstRate'], message: 'Select a GST rate' });
    }
  });

export const purchaseFormSchema = z
  .object({
    purchaseDate: date,
    vendorId: z.coerce.number({ error: 'Select a vendor' }).int().positive('Select a vendor'),
    invoiceNumber: z.string().trim().min(1, 'Invoice number is required').max(50),
    category: choice('Select a category'),
    taxableAmount: money('Taxable amount'),
    gstRate: rate,
    payNow: z.boolean(),
    initialAmount: z.coerce.number().min(0, 'Cannot be negative'),
    initialMode: choice('Select a payment mode'),
  })
  .superRefine((v, ctx) => {
    if (v.payNow && !(v.initialAmount > 0)) {
      ctx.addIssue({ code: 'custom', path: ['initialAmount'], message: 'Enter the amount paid' });
    }
  });

export const transactionFormSchema = z
  .object({
    date,
    type: choice('Select a type'),
    description: z.string().trim().min(3, 'Description is required'),
    purchaseId: z.coerce.number().int().min(0),
    paymentMode: choice('Select a payment mode'),
    amount: money('Amount'),
    remarks: z.string().trim().max(500),
  })
  .superRefine((v, ctx) => {
    if (v.type === 'PURCHASE_PAYMENT' && !v.purchaseId) {
      ctx.addIssue({ code: 'custom', path: ['purchaseId'], message: 'Select the purchase being paid' });
    }
  });

export type VendorForm = z.input<typeof vendorFormSchema>;
export type ExpenseForm = z.input<typeof expenseFormSchema>;
export type PurchaseForm = z.input<typeof purchaseFormSchema>;
export type TransactionForm = z.input<typeof transactionFormSchema>;
