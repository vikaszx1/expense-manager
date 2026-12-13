import { z } from 'zod';

const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

export const vendorSchema = z
  .object({
    name: z.string().trim().min(2, 'Vendor name is required').max(150),
    contactNumber: z
      .string()
      .trim()
      .regex(/^[6-9]\d{9}$|^0\d{9,11}$/, 'Enter a valid 10-digit mobile or landline with STD code'),
    gstin: z
      .string()
      .trim()
      .toUpperCase()
      .optional()
      .nullable()
      .transform((v) => (v ? v : null))
      .refine((v) => v === null || GSTIN_REGEX.test(v), 'Invalid GSTIN format (15 characters, e.g. 27AAPFU0939F1ZV)'),
    registrationStatus: z.enum(['REGISTERED', 'UNREGISTERED', 'COMPOSITION']),
    address: z.string().trim().min(5, 'Address is required').max(500),
  })
  .superRefine((v, ctx) => {
    if (v.registrationStatus !== 'UNREGISTERED' && !v.gstin) {
      ctx.addIssue({ code: 'custom', path: ['gstin'], message: 'GSTIN is required for GST-registered vendors' });
    }
    if (v.registrationStatus === 'UNREGISTERED' && v.gstin) {
      ctx.addIssue({ code: 'custom', path: ['gstin'], message: 'Unregistered vendors cannot have a GSTIN' });
    }
  });

export type VendorInput = z.infer<typeof vendorSchema>;
