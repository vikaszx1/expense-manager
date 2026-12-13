import type { Prisma, PaymentStatus } from '@prisma/client';
import { prisma, type TxClient } from '../lib/prisma.js';
import { AppError, badRequest, conflict, notFound } from '../utils/errors.js';
import { num, parseDate } from '../utils/format.js';
import { calcPurchaseAmounts, toPaise } from '../utils/money.js';
import type { PurchaseCreateInput, PurchaseUpdateInput } from '../validators/purchase.js';
import { paginate, serializePurchase, serializeTransaction } from './serializers.js';

interface PurchaseListParams {
  page: number;
  pageSize: number;
  search?: string;
  from?: string;
  to?: string;
  vendorId?: number;
  paymentStatus?: PaymentStatus;
  gst?: 'GST' | 'NON_GST';
}

const withVendor = { vendor: { select: { id: true, name: true } } } as const;

export async function listPurchases(p: PurchaseListParams) {
  const where: Prisma.PurchaseWhereInput = {
    ...(p.vendorId && { vendorId: p.vendorId }),
    ...(p.paymentStatus && { paymentStatus: p.paymentStatus }),
    ...(p.gst === 'GST' && { gstRate: { gt: 0 } }),
    ...(p.gst === 'NON_GST' && { gstRate: 0 }),
    ...((p.from || p.to) && {
      purchaseDate: { ...(p.from && { gte: parseDate(p.from) }), ...(p.to && { lte: parseDate(p.to) }) },
    }),
    ...(p.search && {
      OR: [
        { invoiceNumber: { contains: p.search, mode: 'insensitive' } },
        { vendor: { name: { contains: p.search, mode: 'insensitive' } } },
      ],
    }),
  };
  const [rows, total] = await prisma.$transaction([
    prisma.purchase.findMany({
      where,
      include: withVendor,
      orderBy: [{ purchaseDate: 'desc' }, { id: 'desc' }],
      skip: (p.page - 1) * p.pageSize,
      take: p.pageSize,
    }),
    prisma.purchase.count({ where }),
  ]);
  return paginate(rows.map(serializePurchase), total, p.page, p.pageSize);
}

/** Purchase with its payment history. */
export async function getPurchase(id: number) {
  const purchase = await prisma.purchase.findUnique({
    where: { id },
    include: { ...withVendor, transactions: { orderBy: [{ date: 'asc' }, { id: 'asc' }] } },
  });
  if (!purchase) throw notFound('Purchase');
  return { ...serializePurchase(purchase), payments: purchase.transactions.map(serializeTransaction) };
}

async function assertVendorExists(tx: TxClient, vendorId: number) {
  const vendor = await tx.vendor.findUnique({ where: { id: vendorId }, select: { id: true } });
  if (!vendor) throw badRequest('Selected vendor does not exist', { vendorId: ['Vendor not found'] });
}

/**
 * Single source of truth for a purchase's payment figures:
 * amountPaid = SUM(PURCHASE_PAYMENT transactions). Called inside the same DB
 * transaction as any payment change. The row is locked (FOR UPDATE) so two
 * concurrent payments can't both pass the overpayment check.
 */
export async function recalcPurchase(tx: TxClient, purchaseId: number) {
  await tx.$queryRaw`SELECT id FROM "Purchase" WHERE id = ${purchaseId} FOR UPDATE`;
  const purchase = await tx.purchase.findUnique({ where: { id: purchaseId } });
  if (!purchase) throw notFound('Purchase');

  const agg = await tx.transaction.aggregate({
    where: { purchaseId, type: 'PURCHASE_PAYMENT' },
    _sum: { amount: true },
  });
  const paid = num(agg._sum.amount);
  const invoiceTotal = num(purchase.invoiceTotal);
  if (toPaise(paid) > toPaise(invoiceTotal)) {
    throw conflict(
      `Payments (₹${paid.toFixed(2)}) would exceed the invoice total (₹${invoiceTotal.toFixed(2)}) of this purchase`,
    );
  }
  const calc = calcPurchaseAmounts(num(purchase.taxableAmount), num(purchase.gstRate), paid);
  return tx.purchase.update({
    where: { id: purchaseId },
    data: { amountPaid: calc.amountPaid, balanceDue: calc.balanceDue, paymentStatus: calc.paymentStatus },
  });
}

async function assertInvoiceFree(tx: TxClient, vendorId: number, invoiceNumber: string, exceptId?: number) {
  const clash = await tx.purchase.findUnique({
    where: { vendorId_invoiceNumber: { vendorId, invoiceNumber } },
    select: { id: true },
  });
  if (clash && clash.id !== exceptId) {
    throw new AppError(409, `Invoice ${invoiceNumber} is already recorded for this vendor`, 'DUPLICATE', {
      invoiceNumber: ['Duplicate invoice number for this vendor'],
    });
  }
}

export async function createPurchase(input: PurchaseCreateInput) {
  const calc = calcPurchaseAmounts(input.taxableAmount, input.gstRate, 0);
  if (input.initialPayment && toPaise(input.initialPayment.amount) > toPaise(calc.invoiceTotal)) {
    throw badRequest('Initial payment cannot exceed the invoice total', {
      'initialPayment.amount': [`Maximum is ₹${calc.invoiceTotal.toFixed(2)}`],
    });
  }

  const id = await prisma.$transaction(async (tx) => {
    await assertVendorExists(tx, input.vendorId);
    await assertInvoiceFree(tx, input.vendorId, input.invoiceNumber);
    const purchase = await tx.purchase.create({
      data: {
        purchaseDate: parseDate(input.purchaseDate),
        vendorId: input.vendorId,
        invoiceNumber: input.invoiceNumber,
        category: input.category,
        taxableAmount: input.taxableAmount,
        gstRate: input.gstRate,
        gstAmount: calc.gstAmount,
        invoiceTotal: calc.invoiceTotal,
        amountPaid: 0,
        balanceDue: calc.invoiceTotal,
        paymentStatus: 'UNPAID',
      },
    });
    if (input.initialPayment) {
      await tx.transaction.create({
        data: {
          date: parseDate(input.initialPayment.date ?? input.purchaseDate),
          type: 'PURCHASE_PAYMENT',
          description: `Payment for invoice ${input.invoiceNumber}`,
          paymentMode: input.initialPayment.paymentMode,
          amount: input.initialPayment.amount,
          purchaseId: purchase.id,
        },
      });
      await recalcPurchase(tx, purchase.id);
    }
    return purchase.id;
  });
  return getPurchase(id);
}

/** Editing amounts recomputes GST/total; the new total can't drop below what is already paid. */
export async function updatePurchase(id: number, input: PurchaseUpdateInput) {
  await prisma.$transaction(async (tx) => {
    const existing = await tx.purchase.findUnique({ where: { id } });
    if (!existing) throw notFound('Purchase');
    await assertVendorExists(tx, input.vendorId);
    await assertInvoiceFree(tx, input.vendorId, input.invoiceNumber, id);

    const paid = num(existing.amountPaid);
    const calc = calcPurchaseAmounts(input.taxableAmount, input.gstRate, 0);
    if (toPaise(calc.invoiceTotal) < toPaise(paid)) {
      throw conflict(
        `New invoice total ₹${calc.invoiceTotal.toFixed(2)} is less than the ₹${paid.toFixed(2)} already paid. Adjust the payments first.`,
      );
    }
    await tx.purchase.update({
      where: { id },
      data: {
        purchaseDate: parseDate(input.purchaseDate),
        vendorId: input.vendorId,
        invoiceNumber: input.invoiceNumber,
        category: input.category,
        taxableAmount: input.taxableAmount,
        gstRate: input.gstRate,
        gstAmount: calc.gstAmount,
        invoiceTotal: calc.invoiceTotal,
      },
    });
    await recalcPurchase(tx, id);
  });
  return getPurchase(id);
}

/** Purchases with recorded payments are protected - delete the payments first. */
export async function deletePurchase(id: number) {
  const purchase = await prisma.purchase.findUnique({
    where: { id },
    include: { _count: { select: { transactions: true } } },
  });
  if (!purchase) throw notFound('Purchase');
  if (purchase._count.transactions > 0) {
    throw conflict(
      `Cannot delete invoice ${purchase.invoiceNumber}: it has ${purchase._count.transactions} payment(s) recorded. Delete those transactions first.`,
    );
  }
  await prisma.purchase.delete({ where: { id } });
}
