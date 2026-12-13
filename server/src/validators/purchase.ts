import { z } from 'zod';
import { amount, gstRate, isoDate, PAYMENT_MODES, optionalParam } from './common.js';

export const PURCHASE_CATEGORIES = [
  'OFFICE_EQUIPMENT',
  'IT_HARDWARE',
  'SOFTWARE',
  'FURNITURE',
  'SUPPLIES',
  'SERVICES',
  'OTHER',
] as const;

const purchaseBase = z.object({
  purchaseDate: isoDate,
  vendorId: z.coerce.number().int().positive('Select a vendor'),
  invoiceNumber: z.string().trim().min(1, 'Invoice number is required').max(50),
  category: z.enum(PURCHASE_CATEGORIES, { error: 'Select a valid category' }),
  taxableAmount: amount('Taxable amount'),
  gstRate: gstRate.default(0),
});

/**
 * On create, an optional initial payment can be recorded. It is stored as a
 * PURCHASE_PAYMENT transaction - amountPaid is never written directly.
 */
export const purchaseCreateSchema = purchaseBase.extend({
  initialPayment: z
    .object({
      amount: amount('Payment amount'),
      paymentMode: z.enum(PAYMENT_MODES),
      date: isoDate.optional(),
    })
    .optional()
    .nullable(),
});

export const purchaseUpdateSchema = purchaseBase;

export const purchaseListQuery = z.object({
  vendorId: optionalParam(z.coerce.number().int().positive()),
  paymentStatus: optionalParam(z.enum(['PAID', 'PARTIAL', 'UNPAID'])),
  gst: optionalParam(z.enum(['GST', 'NON_GST'])),
});

export type PurchaseCreateInput = z.infer<typeof purchaseCreateSchema>;
export type PurchaseUpdateInput = z.infer<typeof purchaseUpdateSchema>;
