import { z } from 'zod';
import { GST_RATES } from '../utils/money.js';

export const PAYMENT_MODES = ['CASH', 'UPI', 'BANK', 'CARD'] as const;

/** 'YYYY-MM-DD', a real calendar date, not in the future. */
export const isoDate = z.iso
  .date({ error: 'Date must be in YYYY-MM-DD format' })
  .refine((d) => d <= new Date().toISOString().slice(0, 10), 'Date cannot be in the future');

/** Positive rupee amount with at most 2 decimal places. */
export const amount = (label = 'Amount') =>
  z.coerce
    .number({ error: `${label} must be a number` })
    .positive(`${label} must be greater than 0`)
    .max(99_999_999.99, `${label} is too large`)
    .refine((v) => Math.abs(Math.round(v * 100) - v * 100) < 1e-6, `${label} can have at most 2 decimal places`);

export const gstRate = z.coerce
  .number({ error: 'GST rate must be a number' })
  .refine((r) => (GST_RATES as readonly number[]).includes(r), {
    message: `GST rate must be one of: ${GST_RATES.join(', ')}`,
  });

export const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((v) => (v ? v : null));

export const idParam = z.object({
  id: z.coerce.number({ error: 'Id must be a number' }).int('Id must be a whole number').positive('Id must be positive'),
});

/** Query-string param that may be absent or empty (`?from=`). */
export const optionalParam = <T extends z.ZodType>(schema: T) =>
  z.preprocess((v) => (v === '' ? undefined : v), schema.optional());

export const listQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  search: optionalParam(z.string().trim()),
  from: optionalParam(z.iso.date({ error: 'from must be YYYY-MM-DD' })),
  to: optionalParam(z.iso.date({ error: 'to must be YYYY-MM-DD' })),
});
