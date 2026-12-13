import { Router } from 'express';
import * as vendors from '../services/vendor.service.js';
import * as expenses from '../services/expense.service.js';
import * as purchases from '../services/purchase.service.js';
import * as transactions from '../services/transaction.service.js';
import { getDashboard } from '../services/dashboard.service.js';
import { vendorSchema } from '../validators/vendor.js';
import { EXPENSE_CATEGORIES, expenseListQuery, expenseSchema } from '../validators/expense.js';
import { PURCHASE_CATEGORIES, purchaseCreateSchema, purchaseListQuery, purchaseUpdateSchema } from '../validators/purchase.js';
import { MANUAL_TRANSACTION_TYPES, TRANSACTION_TYPES, transactionListQuery, transactionSchema } from '../validators/transaction.js';
import { PAYMENT_MODES } from '../validators/common.js';
import { GST_RATES } from '../utils/money.js';
import { crudRouter } from './crud.js';

export const api = Router();

api.get('/health', (_req, res) => {
  res.json({ status: 'ok' });
});

/** Dropdown options so the client never hard-codes enums. */
api.get('/meta', (_req, res) => {
  res.json({
    data: {
      expenseCategories: EXPENSE_CATEGORIES,
      purchaseCategories: PURCHASE_CATEGORIES,
      paymentModes: PAYMENT_MODES,
      transactionTypes: TRANSACTION_TYPES,
      manualTransactionTypes: MANUAL_TRANSACTION_TYPES, // types the user may create by hand (EXPENSE comes from Expenses)
      gstRates: GST_RATES,
      registrationStatuses: ['REGISTERED', 'UNREGISTERED', 'COMPOSITION'],
    },
  });
});

api.get('/dashboard', async (_req, res) => {
  res.json({ data: await getDashboard() });
});

api.use(
  '/vendors',
  crudRouter(
    {
      list: vendors.listVendors,
      get: vendors.getVendor,
      create: vendors.createVendor,
      update: vendors.updateVendor,
      remove: vendors.deleteVendor,
    },
    { create: vendorSchema, update: vendorSchema },
    'Vendor',
  ),
);

api.use(
  '/expenses',
  crudRouter(
    {
      list: expenses.listExpenses,
      get: expenses.getExpense,
      create: expenses.createExpense,
      update: expenses.updateExpense,
      remove: expenses.deleteExpense,
    },
    { filters: expenseListQuery, create: expenseSchema, update: expenseSchema },
    'Expense',
  ),
);

api.use(
  '/purchases',
  crudRouter(
    {
      list: purchases.listPurchases,
      get: purchases.getPurchase,
      create: purchases.createPurchase,
      update: purchases.updatePurchase,
      remove: purchases.deletePurchase,
    },
    { filters: purchaseListQuery, create: purchaseCreateSchema, update: purchaseUpdateSchema },
    'Purchase',
  ),
);

api.use(
  '/transactions',
  crudRouter(
    {
      list: transactions.listTransactions,
      get: transactions.getTransaction,
      create: transactions.createTransaction,
      update: transactions.updateTransaction,
      remove: transactions.deleteTransaction,
    },
    { filters: transactionListQuery, create: transactionSchema, update: transactionSchema },
    'Transaction',
  ),
);
