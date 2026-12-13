import { z } from 'zod';
import { amount, gstRate, isoDate, optionalText, PAYMENT_MODES, optionalParam } from './common.js';

export const EXPENSE_CATEGORIES = [
  'RENT',
  'ELECTRICITY',
  'INTERNET',
  'TRAVEL',
  'STATIONERY',
  'MAINTENANCE',
  'EMPLOYEE_EXPENSES',
  'MISCELLANEOUS',
] as const;

export const expenseSchema = z
  .object({
    date: isoDate,
    description: z.string().trim().min(3, 'Description is required').max(255),
    category: z.enum(EXPENSE_CATEGORIES, { error: 'Select a valid category' }),
    amount: amount(),
    paymentMode: z.enum(PAYMENT_MODES, { error: 'Select a valid payment mode' }),
    gstApplicable: z.coerce.boolean(),
    gstRate: gstRate.default(0),
    billReference: optionalText(50),
  })
  .superRefine((v, ctx) => {
    if (v.gstApplicable && v.gstRate === 0) {
      ctx.addIssue({ code: 'custom', path: ['gstRate'], message: 'Select a GST rate when GST is applicable' });
    }
  });

export const expenseListQuery = z.object({
  category: optionalParam(z.enum(EXPENSE_CATEGORIES)),
  paymentMode: optionalParam(z.enum(PAYMENT_MODES)),
});

export type ExpenseInput = z.infer<typeof expenseSchema>;
