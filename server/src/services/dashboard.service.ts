import { prisma } from '../lib/prisma.js';
import { num } from '../utils/format.js';
import { sumRupees } from '../utils/money.js';

const ONLINE_MODES = ['UPI', 'BANK', 'CARD'] as const;

/**
 * Every figure is aggregated in PostgreSQL from live records.
 *
 * Definitions:
 * - Total expenses        = SUM(expenses.totalAmount)            (incl. GST)
 * - Total purchases       = SUM(purchases.invoiceTotal)          (incl. GST)
 * - Total amount paid     = SUM(transactions of type EXPENSE + PURCHASE_PAYMENT)
 * - Total outstanding     = SUM(purchases.balanceDue)
 * - Internal transfers and advances are reported separately and never counted as expenses.
 */
export async function getDashboard() {
  const [
    expenseTotals,
    purchaseTotals,
    expenseByMode,
    expenseByCategory,
    gstPurchases,
    nonGstPurchases,
    purchaseByStatus,
    txnByType,
    monthly,
    topOutstanding,
  ] = await Promise.all([
    prisma.expense.aggregate({ _sum: { totalAmount: true, gstAmount: true }, _count: true }),
    prisma.purchase.aggregate({
      _sum: { invoiceTotal: true, amountPaid: true, balanceDue: true, gstAmount: true },
      _count: true,
    }),
    prisma.expense.groupBy({ by: ['paymentMode'], _sum: { totalAmount: true }, _count: true }),
    prisma.expense.groupBy({
      by: ['category'],
      _sum: { totalAmount: true },
      _count: true,
      orderBy: { _sum: { totalAmount: 'desc' } },
    }),
    prisma.purchase.aggregate({ where: { gstRate: { gt: 0 } }, _sum: { invoiceTotal: true, gstAmount: true }, _count: true }),
    prisma.purchase.aggregate({ where: { gstRate: 0 }, _sum: { invoiceTotal: true }, _count: true }),
    prisma.purchase.groupBy({ by: ['paymentStatus'], _sum: { balanceDue: true, invoiceTotal: true }, _count: true }),
    prisma.transaction.groupBy({ by: ['type'], _sum: { amount: true }, _count: true }),
    prisma.$queryRaw<{ month: string; expenses: string; purchases: string }[]>`
      WITH months AS (
        SELECT to_char(m, 'YYYY-MM') AS month
        FROM generate_series(date_trunc('month', CURRENT_DATE) - INTERVAL '5 months',
                             date_trunc('month', CURRENT_DATE), INTERVAL '1 month') AS m
      )
      SELECT months.month,
        COALESCE((SELECT SUM("totalAmount") FROM "Expense" e WHERE to_char(e.date, 'YYYY-MM') = months.month), 0)::text AS expenses,
        COALESCE((SELECT SUM("invoiceTotal") FROM "Purchase" p WHERE to_char(p."purchaseDate", 'YYYY-MM') = months.month), 0)::text AS purchases
      FROM months ORDER BY months.month`,
    prisma.purchase.findMany({
      where: { balanceDue: { gt: 0 } },
      orderBy: { balanceDue: 'desc' },
      take: 5,
      include: { vendor: { select: { name: true } } },
    }),
  ]);

  const txnSum = (type: string) => num(txnByType.find((t) => t.type === type)?._sum.amount);
  const modeSum = (modes: readonly string[]) =>
    sumRupees(expenseByMode.filter((m) => modes.includes(m.paymentMode)).map((m) => m._sum.totalAmount ?? 0));

  const expensesPaid = txnSum('EXPENSE');
  const purchasePayments = txnSum('PURCHASE_PAYMENT');

  return {
    summary: {
      totalExpenses: num(expenseTotals._sum.totalAmount),
      totalPurchases: num(purchaseTotals._sum.invoiceTotal),
      totalPaid: sumRupees([expensesPaid, purchasePayments]),
      totalOutstanding: num(purchaseTotals._sum.balanceDue),
      totalIncome: txnSum('INCOME'),
      expenseCount: expenseTotals._count,
      purchaseCount: purchaseTotals._count,
      gstPaidOnExpenses: num(expenseTotals._sum.gstAmount),
      gstPaidOnPurchases: num(purchaseTotals._sum.gstAmount),
    },
    paidBreakdown: { expenses: expensesPaid, purchasePayments },
    nonExpenseOutflows: {
      internalTransfers: txnSum('INTERNAL_TRANSFER'),
      advances: txnSum('ADVANCE'),
    },
    expensesByMode: {
      cash: modeSum(['CASH']),
      online: modeSum(ONLINE_MODES),
      byMode: expenseByMode.map((m) => ({ mode: m.paymentMode, amount: num(m._sum.totalAmount), count: m._count })),
    },
    purchasesByGst: {
      gst: { count: gstPurchases._count, amount: num(gstPurchases._sum.invoiceTotal), gstAmount: num(gstPurchases._sum.gstAmount) },
      nonGst: { count: nonGstPurchases._count, amount: num(nonGstPurchases._sum.invoiceTotal) },
    },
    expensesByCategory: expenseByCategory.map((c) => ({
      category: c.category,
      amount: num(c._sum.totalAmount),
      count: c._count,
    })),
    purchasesByStatus: purchaseByStatus.map((s) => ({
      status: s.paymentStatus,
      count: s._count,
      invoiceTotal: num(s._sum.invoiceTotal),
      balanceDue: num(s._sum.balanceDue),
    })),
    monthlyTrend: monthly.map((m) => ({ month: m.month, expenses: Number(m.expenses), purchases: Number(m.purchases) })),
    topOutstanding: topOutstanding.map((p) => ({
      id: p.id,
      invoiceNumber: p.invoiceNumber,
      vendorName: p.vendor.name,
      balanceDue: num(p.balanceDue),
      paymentStatus: p.paymentStatus,
    })),
  };
}
