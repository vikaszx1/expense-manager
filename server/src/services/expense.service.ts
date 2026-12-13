import type { Prisma, ExpenseCategory, PaymentMode } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { notFound } from '../utils/errors.js';
import { parseDate } from '../utils/format.js';
import { calcExpenseAmounts } from '../utils/money.js';
import type { ExpenseInput } from '../validators/expense.js';
import { paginate, serializeExpense } from './serializers.js';

interface ExpenseListParams {
  page: number;
  pageSize: number;
  search?: string;
  from?: string;
  to?: string;
  category?: ExpenseCategory;
  paymentMode?: PaymentMode;
}

export async function listExpenses(p: ExpenseListParams) {
  const where: Prisma.ExpenseWhereInput = {
    ...(p.category && { category: p.category }),
    ...(p.paymentMode && { paymentMode: p.paymentMode }),
    ...((p.from || p.to) && {
      date: { ...(p.from && { gte: parseDate(p.from) }), ...(p.to && { lte: parseDate(p.to) }) },
    }),
    ...(p.search && {
      OR: [
        { description: { contains: p.search, mode: 'insensitive' } },
        { billReference: { contains: p.search, mode: 'insensitive' } },
      ],
    }),
  };
  const [rows, total] = await prisma.$transaction([
    prisma.expense.findMany({
      where,
      orderBy: [{ date: 'desc' }, { id: 'desc' }],
      skip: (p.page - 1) * p.pageSize,
      take: p.pageSize,
    }),
    prisma.expense.count({ where }),
  ]);
  return paginate(rows.map(serializeExpense), total, p.page, p.pageSize);
}

export async function getExpense(id: number) {
  const expense = await prisma.expense.findUnique({ where: { id } });
  if (!expense) throw notFound('Expense');
  return serializeExpense(expense);
}

/** GST and total are always computed here - client-sent values are ignored. */
function toExpenseData(input: ExpenseInput) {
  const calc = calcExpenseAmounts(input.amount, input.gstApplicable, input.gstRate);
  return {
    date: parseDate(input.date),
    description: input.description,
    category: input.category,
    amount: input.amount,
    paymentMode: input.paymentMode,
    gstApplicable: input.gstApplicable,
    gstRate: calc.gstRate,
    gstAmount: calc.gstAmount,
    totalAmount: calc.totalAmount,
    billReference: input.billReference,
  };
}

/** The ledger entry mirrors the expense, so the transactions page shows every outflow. */
function ledgerEntry(data: ReturnType<typeof toExpenseData>) {
  return {
    date: data.date,
    type: 'EXPENSE' as const,
    description: data.description,
    paymentMode: data.paymentMode,
    amount: data.totalAmount,
    remarks: data.billReference ? `Bill: ${data.billReference}` : null,
  };
}

export async function createExpense(input: ExpenseInput) {
  const data = toExpenseData(input);
  const expense = await prisma.expense.create({
    data: { ...data, transaction: { create: ledgerEntry(data) } },
  });
  return serializeExpense(expense);
}

export async function updateExpense(id: number, input: ExpenseInput) {
  await getExpense(id);
  const data = toExpenseData(input);
  const expense = await prisma.expense.update({
    where: { id },
    data: {
      ...data,
      transaction: { upsert: { create: ledgerEntry(data), update: ledgerEntry(data) } },
    },
  });
  return serializeExpense(expense);
}

/** Its ledger entry is removed by ON DELETE CASCADE. */
export async function deleteExpense(id: number) {
  await getExpense(id);
  await prisma.expense.delete({ where: { id } });
}
