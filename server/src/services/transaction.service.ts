import type { Prisma, PaymentMode, TransactionType } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { badRequest, conflict, notFound } from '../utils/errors.js';
import { parseDate } from '../utils/format.js';
import type { TransactionInput } from '../validators/transaction.js';
import { recalcPurchase } from './purchase.service.js';
import { paginate, serializeTransaction } from './serializers.js';

interface TransactionListParams {
  page: number;
  pageSize: number;
  search?: string;
  from?: string;
  to?: string;
  type?: TransactionType;
  paymentMode?: PaymentMode;
  purchaseId?: number;
}

export async function listTransactions(p: TransactionListParams) {
  const where: Prisma.TransactionWhereInput = {
    ...(p.type && { type: p.type }),
    ...(p.paymentMode && { paymentMode: p.paymentMode }),
    ...(p.purchaseId && { purchaseId: p.purchaseId }),
    ...((p.from || p.to) && {
      date: { ...(p.from && { gte: parseDate(p.from) }), ...(p.to && { lte: parseDate(p.to) }) },
    }),
    ...(p.search && {
      OR: [
        { description: { contains: p.search, mode: 'insensitive' } },
        { remarks: { contains: p.search, mode: 'insensitive' } },
      ],
    }),
  };
  const [rows, total] = await prisma.$transaction([
    prisma.transaction.findMany({
      where,
      orderBy: [{ date: 'desc' }, { id: 'desc' }],
      skip: (p.page - 1) * p.pageSize,
      take: p.pageSize,
    }),
    prisma.transaction.count({ where }),
  ]);
  return paginate(rows.map(serializeTransaction), total, p.page, p.pageSize);
}

export async function getTransaction(id: number) {
  const txn = await prisma.transaction.findUnique({ where: { id } });
  if (!txn) throw notFound('Transaction');
  return serializeTransaction(txn);
}

function toData(input: TransactionInput) {
  return {
    date: parseDate(input.date),
    type: input.type,
    description: input.description,
    paymentMode: input.paymentMode,
    amount: input.amount,
    remarks: input.remarks,
    purchaseId: input.type === 'PURCHASE_PAYMENT' ? (input.purchaseId ?? null) : null,
  };
}

async function assertPurchaseExists(purchaseId: number | null) {
  if (!purchaseId) return;
  const exists = await prisma.purchase.findUnique({ where: { id: purchaseId }, select: { id: true } });
  if (!exists) throw badRequest('Selected purchase does not exist', { purchaseId: ['Purchase not found'] });
}

export async function createTransaction(input: TransactionInput) {
  const data = toData(input);
  await assertPurchaseExists(data.purchaseId);
  const created = await prisma.$transaction(async (tx) => {
    const txn = await tx.transaction.create({ data });
    // Recalculating inside the same DB transaction rolls the insert back on overpayment.
    if (txn.purchaseId) await recalcPurchase(tx, txn.purchaseId);
    return txn;
  });
  return serializeTransaction(created);
}

async function getEditable(id: number) {
  const existing = await prisma.transaction.findUnique({ where: { id } });
  if (!existing) throw notFound('Transaction');
  if (existing.expenseId !== null) {
    throw conflict('This entry was created from an expense. Edit or delete it from the Expenses page.');
  }
  return existing;
}

export async function updateTransaction(id: number, input: TransactionInput) {
  const existing = await getEditable(id);
  const data = toData(input);
  await assertPurchaseExists(data.purchaseId);
  const updated = await prisma.$transaction(async (tx) => {
    const txn = await tx.transaction.update({ where: { id }, data });
    // Both the old and the new purchase (if it changed) need fresh totals.
    const affected = new Set([existing.purchaseId, txn.purchaseId].filter((x): x is number => x !== null));
    for (const purchaseId of affected) await recalcPurchase(tx, purchaseId);
    return txn;
  });
  return serializeTransaction(updated);
}

export async function deleteTransaction(id: number) {
  const existing = await getEditable(id);
  await prisma.$transaction(async (tx) => {
    await tx.transaction.delete({ where: { id } });
    if (existing.purchaseId) await recalcPurchase(tx, existing.purchaseId);
  });
}
