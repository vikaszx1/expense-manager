import { describe, expect, it } from 'vitest';
import { vendorSchema } from '../src/validators/vendor.js';
import { expenseSchema } from '../src/validators/expense.js';
import { purchaseCreateSchema } from '../src/validators/purchase.js';
import { transactionSchema } from '../src/validators/transaction.js';

const vendor = {
  name: 'Sharma Office Supplies',
  contactNumber: '9876543210',
  gstin: '27aapfs1234k1z5',
  registrationStatus: 'REGISTERED',
  address: '12, MG Road, Pune',
};

describe('vendorSchema', () => {
  it('accepts a valid vendor and upper-cases GSTIN', () => {
    expect(vendorSchema.parse(vendor).gstin).toBe('27AAPFS1234K1Z5');
  });
  it('requires GSTIN for registered vendors', () => {
    expect(vendorSchema.safeParse({ ...vendor, gstin: '' }).success).toBe(false);
  });
  it('rejects a GSTIN for unregistered vendors', () => {
    expect(vendorSchema.safeParse({ ...vendor, registrationStatus: 'UNREGISTERED' }).success).toBe(false);
  });
  it('rejects malformed GSTIN and phone', () => {
    expect(vendorSchema.safeParse({ ...vendor, gstin: '27ABC' }).success).toBe(false);
    expect(vendorSchema.safeParse({ ...vendor, contactNumber: '12345' }).success).toBe(false);
  });
});

describe('expenseSchema', () => {
  const expense = {
    date: '2026-01-15',
    description: 'Office rent',
    category: 'RENT',
    amount: 45000,
    paymentMode: 'BANK',
    gstApplicable: true,
    gstRate: 18,
  };
  it('accepts a valid expense', () => {
    expect(expenseSchema.safeParse(expense).success).toBe(true);
  });
  it('needs a rate when GST is applicable', () => {
    expect(expenseSchema.safeParse({ ...expense, gstRate: 0 }).success).toBe(false);
  });
  it('rejects unknown GST slabs, negative amounts, 3 decimals and future dates', () => {
    expect(expenseSchema.safeParse({ ...expense, gstRate: 15 }).success).toBe(false);
    expect(expenseSchema.safeParse({ ...expense, amount: -5 }).success).toBe(false);
    expect(expenseSchema.safeParse({ ...expense, amount: 10.555 }).success).toBe(false);
    expect(expenseSchema.safeParse({ ...expense, date: '2999-01-01' }).success).toBe(false);
  });
});

describe('purchaseCreateSchema', () => {
  it('accepts a purchase without GST and without payment', () => {
    const r = purchaseCreateSchema.safeParse({
      purchaseDate: '2026-01-10',
      vendorId: 1,
      invoiceNumber: 'INV-1',
      category: 'SUPPLIES',
      taxableAmount: 500,
    });
    expect(r.success && r.data.gstRate).toBe(0);
  });
});

describe('transactionSchema', () => {
  const base = { date: '2026-01-10', description: 'Payment', paymentMode: 'UPI', amount: 100 };
  it('requires a purchase for purchase payments', () => {
    expect(transactionSchema.safeParse({ ...base, type: 'PURCHASE_PAYMENT' }).success).toBe(false);
    expect(transactionSchema.safeParse({ ...base, type: 'PURCHASE_PAYMENT', purchaseId: 3 }).success).toBe(true);
  });
  it('blocks purchase references on other types', () => {
    expect(transactionSchema.safeParse({ ...base, type: 'INCOME', purchaseId: 3 }).success).toBe(false);
  });
  it('does not allow manual EXPENSE entries', () => {
    expect(transactionSchema.safeParse({ ...base, type: 'EXPENSE' }).success).toBe(false);
  });
});
