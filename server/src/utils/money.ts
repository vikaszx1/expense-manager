/**
 * All money maths happens in integer paise to avoid floating point errors
 * (0.1 + 0.2 !== 0.3). Values are converted back to rupees only for output.
 */

/** GST slabs accepted by the app (12% and 28% kept for invoices dated before the Sept 2025 rate change). */
export const GST_RATES = [0, 0.25, 3, 5, 12, 18, 28, 40] as const;

type Numeric = number | string | { toString(): string };

/** Rupees (number, string or Prisma.Decimal) -> integer paise. */
export function toPaise(value: Numeric): number {
  const n = typeof value === 'number' ? value : Number(value.toString());
  if (!Number.isFinite(n)) throw new Error(`Invalid amount: ${String(value)}`);
  return Math.round(n * 100);
}

/** Integer paise -> rupees with 2 decimals. */
export function toRupees(paise: number): number {
  return Math.round(paise) / 100;
}

/** GST on a base amount, rounded half-up to the nearest paisa. */
export function gstPaise(basePaise: number, ratePercent: number): number {
  const rateBasisPoints = Math.round(ratePercent * 100); // 18% -> 1800
  return Math.round((basePaise * rateBasisPoints) / 10_000);
}

export interface ExpenseAmounts {
  gstRate: number;
  gstAmount: number;
  totalAmount: number;
}

/** Expense: amount is the pre-tax value; GST is added on top when applicable. */
export function calcExpenseAmounts(amount: number, gstApplicable: boolean, gstRate: number): ExpenseAmounts {
  const base = toPaise(amount);
  const rate = gstApplicable ? gstRate : 0;
  const gst = gstPaise(base, rate);
  return { gstRate: rate, gstAmount: toRupees(gst), totalAmount: toRupees(base + gst) };
}

export type PaymentStatus = 'PAID' | 'PARTIAL' | 'UNPAID';

export function derivePaymentStatus(invoiceTotal: number, amountPaid: number): PaymentStatus {
  const total = toPaise(invoiceTotal);
  const paid = toPaise(amountPaid);
  if (paid <= 0) return 'UNPAID';
  if (paid >= total) return 'PAID';
  return 'PARTIAL';
}

export interface PurchaseAmounts {
  gstAmount: number;
  invoiceTotal: number;
  amountPaid: number;
  balanceDue: number;
  paymentStatus: PaymentStatus;
}

/** Purchase: invoice total = taxable + GST; balance = total - paid; status derived from both. */
export function calcPurchaseAmounts(taxableAmount: number, gstRate: number, amountPaid = 0): PurchaseAmounts {
  const taxable = toPaise(taxableAmount);
  const gst = gstPaise(taxable, gstRate);
  const total = taxable + gst;
  const paid = toPaise(amountPaid);
  if (paid < 0) throw new Error('Amount paid cannot be negative');
  if (paid > total) throw new Error('Amount paid cannot exceed invoice total');
  return {
    gstAmount: toRupees(gst),
    invoiceTotal: toRupees(total),
    amountPaid: toRupees(paid),
    balanceDue: toRupees(total - paid),
    paymentStatus: derivePaymentStatus(toRupees(total), toRupees(paid)),
  };
}

/** Sum a list of amounts exactly. */
export function sumRupees(values: Numeric[]): number {
  return toRupees(values.reduce<number>((acc, v) => acc + toPaise(v), 0));
}
