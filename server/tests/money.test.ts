import { describe, expect, it } from 'vitest';
import {
  calcExpenseAmounts,
  calcPurchaseAmounts,
  derivePaymentStatus,
  gstPaise,
  sumRupees,
  toPaise,
} from '../src/utils/money.js';

describe('toPaise', () => {
  it('avoids float errors', () => {
    expect(toPaise(0.1) + toPaise(0.2)).toBe(toPaise(0.3));
    expect(toPaise('1234.56')).toBe(123456);
  });
  it('rejects non-numbers', () => {
    expect(() => toPaise('abc')).toThrow();
  });
});

describe('gstPaise', () => {
  it('computes GST and rounds half-up to the paisa', () => {
    expect(gstPaise(100000, 18)).toBe(18000); // ₹1000 @18% = ₹180
    expect(gstPaise(999, 18)).toBe(180); // ₹9.99 @18% = 1.7982 -> ₹1.80
    expect(gstPaise(250, 5)).toBe(13); // ₹2.50 @5% = 0.125 -> ₹0.13
    expect(gstPaise(100000, 0.25)).toBe(250);
  });
});

describe('calcExpenseAmounts', () => {
  it('adds GST when applicable', () => {
    expect(calcExpenseAmounts(45000, true, 18)).toEqual({ gstRate: 18, gstAmount: 8100, totalAmount: 53100 });
  });
  it('ignores the rate when GST is not applicable', () => {
    expect(calcExpenseAmounts(860, false, 18)).toEqual({ gstRate: 0, gstAmount: 0, totalAmount: 860 });
  });
  it('handles paise precisely', () => {
    expect(calcExpenseAmounts(6230.5, true, 12)).toEqual({ gstRate: 12, gstAmount: 747.66, totalAmount: 6978.16 });
  });
  it('keeps amount + GST equal to the total (float maths gives 1770.29 here)', () => {
    // 1500.25 x 18% = 270.045 -> rounds half-up to 270.05, so the total must be 1770.30
    const r = calcExpenseAmounts(1500.25, true, 18);
    expect(r).toEqual({ gstRate: 18, gstAmount: 270.05, totalAmount: 1770.3 });
    expect(toPaise(1500.25) + toPaise(r.gstAmount)).toBe(toPaise(r.totalAmount));
  });
});

describe('derivePaymentStatus', () => {
  it.each([
    [1000, 0, 'UNPAID'],
    [1000, 0.01, 'PARTIAL'],
    [1000, 999.99, 'PARTIAL'],
    [1000, 1000, 'PAID'],
  ] as const)('total %d, paid %d -> %s', (total, paid, status) => {
    expect(derivePaymentStatus(total, paid)).toBe(status);
  });
});

describe('calcPurchaseAmounts', () => {
  it('computes GST, invoice total, balance and status', () => {
    expect(calcPurchaseAmounts(14500, 12, 8000)).toEqual({
      gstAmount: 1740,
      invoiceTotal: 16240,
      amountPaid: 8000,
      balanceDue: 8240,
      paymentStatus: 'PARTIAL',
    });
  });
  it('supports purchases without GST', () => {
    expect(calcPurchaseAmounts(4800, 0)).toMatchObject({ gstAmount: 0, invoiceTotal: 4800, balanceDue: 4800, paymentStatus: 'UNPAID' });
  });
  it('marks fully paid invoices as PAID with zero balance', () => {
    expect(calcPurchaseAmounts(128000, 18, 151040)).toMatchObject({ invoiceTotal: 151040, balanceDue: 0, paymentStatus: 'PAID' });
  });
  it('rejects overpayment and negative payment', () => {
    expect(() => calcPurchaseAmounts(1000, 18, 1180.01)).toThrow(/exceed/);
    expect(() => calcPurchaseAmounts(1000, 18, -1)).toThrow(/negative/);
  });
});

describe('sumRupees', () => {
  it('sums exactly', () => {
    expect(sumRupees([0.1, 0.2, '0.3'])).toBe(0.6);
  });
});
