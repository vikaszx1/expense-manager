import { z } from 'zod';
import { amount, isoDate, optionalText, PAYMENT_MODES, optionalParam } from './common.js';

export const TRANSACTION_TYPES = ['INCOME', 'EXPENSE', 'PURCHASE_PAYMENT', 'INTERNAL_TRANSFER', 'ADVANCE'] as const;

/** EXPENSE entries are created by the Expenses module, so they can't be created by hand here. */
export const MANUAL_TRANSACTION_TYPES = ['INCOME', 'PURCHASE_PAYMENT', 'INTERNAL_TRANSFER', 'ADVANCE'] as const;

export const transactionSchema = z
  .object({
    date: isoDate,
    type: z.enum(MANUAL_TRANSACTION_TYPES, {
      error: 'Type must be INCOME, PURCHASE_PAYMENT, INTERNAL_TRANSFER or ADVANCE (expenses are recorded from the Expenses page)',
    }),
    description: z.string().trim().min(3, 'Description is required').max(255),
    purchaseId: z.coerce.number().int().positive().optional().nullable(),
    paymentMode: z.enum(PAYMENT_MODES, { error: 'Select a valid payment mode' }),
    amount: amount(),
    remarks: optionalText(500),
  })
  .superRefine((v, ctx) => {
    if (v.type === 'PURCHASE_PAYMENT' && !v.purchaseId) {
      ctx.addIssue({ code: 'custom', path: ['purchaseId'], message: 'Select the purchase this payment is for' });
    }
    if (v.type !== 'PURCHASE_PAYMENT' && v.purchaseId) {
      ctx.addIssue({ code: 'custom', path: ['purchaseId'], message: 'Only purchase payments can reference a purchase' });
    }
  });

export const transactionListQuery = z.object({
  type: optionalParam(z.enum(TRANSACTION_TYPES)),
  paymentMode: optionalParam(z.enum(PAYMENT_MODES)),
  purchaseId: optionalParam(z.coerce.number().int().positive()),
});

export type TransactionInput = z.infer<typeof transactionSchema>;
