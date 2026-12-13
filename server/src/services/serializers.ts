import type { Expense, Purchase, Transaction, Vendor } from '@prisma/client';
import { displayId, formatDate, num } from '../utils/format.js';

export const serializeVendor = (v: Vendor & { _count?: { purchases: number } }) => ({
  id: v.id,
  vendorId: displayId('vendor', v.id),
  name: v.name,
  contactNumber: v.contactNumber,
  gstin: v.gstin,
  registrationStatus: v.registrationStatus,
  address: v.address,
  purchaseCount: v._count?.purchases,
  createdAt: v.createdAt,
  updatedAt: v.updatedAt,
});

export const serializeExpense = (e: Expense) => ({
  id: e.id,
  expenseId: displayId('expense', e.id),
  date: formatDate(e.date),
  description: e.description,
  category: e.category,
  amount: num(e.amount),
  paymentMode: e.paymentMode,
  gstApplicable: e.gstApplicable,
  gstRate: num(e.gstRate),
  gstAmount: num(e.gstAmount),
  totalAmount: num(e.totalAmount),
  billReference: e.billReference,
  createdAt: e.createdAt,
  updatedAt: e.updatedAt,
});

export const serializePurchase = (p: Purchase & { vendor?: Pick<Vendor, 'id' | 'name'> }) => ({
  id: p.id,
  purchaseId: displayId('purchase', p.id),
  purchaseDate: formatDate(p.purchaseDate),
  vendorId: p.vendorId,
  vendorName: p.vendor?.name,
  invoiceNumber: p.invoiceNumber,
  category: p.category,
  taxableAmount: num(p.taxableAmount),
  gstRate: num(p.gstRate),
  gstAmount: num(p.gstAmount),
  invoiceTotal: num(p.invoiceTotal),
  amountPaid: num(p.amountPaid),
  balanceDue: num(p.balanceDue),
  paymentStatus: p.paymentStatus,
  createdAt: p.createdAt,
  updatedAt: p.updatedAt,
});

export const serializeTransaction = (t: Transaction) => ({
  id: t.id,
  transactionId: displayId('transaction', t.id),
  date: formatDate(t.date),
  type: t.type,
  description: t.description,
  reference: t.purchaseId
    ? displayId('purchase', t.purchaseId)
    : t.expenseId
      ? displayId('expense', t.expenseId)
      : null,
  purchaseId: t.purchaseId,
  expenseId: t.expenseId,
  paymentMode: t.paymentMode,
  amount: num(t.amount),
  remarks: t.remarks,
  /** Expense entries are managed from the Expenses module. */
  readOnly: t.type === 'EXPENSE' && t.expenseId !== null,
  createdAt: t.createdAt,
  updatedAt: t.updatedAt,
});

export interface Paginated<T> {
  data: T[];
  meta: { page: number; pageSize: number; total: number; totalPages: number };
}

export function paginate<T>(data: T[], total: number, page: number, pageSize: number): Paginated<T> {
  return { data, meta: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) } };
}
