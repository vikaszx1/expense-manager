/**
 * Repeatable seed: wipes all tables and inserts demo data through the SAME
 * service layer the API uses, so GST, totals, balances and payment statuses
 * are calculated exactly as they would be for real user input. Every record
 * is also run through the API's Zod validators, so sample data is always valid.
 *
 * Run: npm run db:seed
 */
import 'dotenv/config';
import { prisma } from '../src/lib/prisma.js';
import { createVendor } from '../src/services/vendor.service.js';
import { createExpense } from '../src/services/expense.service.js';
import { createPurchase } from '../src/services/purchase.service.js';
import { createTransaction } from '../src/services/transaction.service.js';
import { vendorSchema } from '../src/validators/vendor.js';
import { expenseSchema, type ExpenseInput } from '../src/validators/expense.js';
import { purchaseCreateSchema } from '../src/validators/purchase.js';
import { transactionSchema, type TransactionInput } from '../src/validators/transaction.js';

/** Dates relative to today so the dashboard's 6-month trend always has data. */
function daysAgo(n: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
}

async function main() {
  console.log('Clearing existing data...');
  await prisma.$executeRawUnsafe(
    'TRUNCATE "Transaction", "Purchase", "Expense", "Vendor" RESTART IDENTITY CASCADE',
  );

  // ---------- Vendors (5) ----------
  const vendorInputs = [
    { name: 'Sharma Office Supplies', contactNumber: '9876543210', gstin: '27AAPFS1234K1Z5', registrationStatus: 'REGISTERED', address: '12, MG Road, Pune, Maharashtra 411001' },
    { name: 'TechNova Computers Pvt Ltd', contactNumber: '9823012345', gstin: '29AACCT5678L1ZQ', registrationStatus: 'REGISTERED', address: '45, Koramangala 5th Block, Bengaluru, Karnataka 560095' },
    { name: 'Gupta Furniture House', contactNumber: '9811122233', gstin: '07ABCPG4321M1Z2', registrationStatus: 'COMPOSITION', address: 'Shop 8, Kirti Nagar Furniture Market, New Delhi 110015' },
    { name: 'Ramesh Electricals', contactNumber: '9900887766', gstin: null, registrationStatus: 'UNREGISTERED', address: 'Near Bus Stand, Hadapsar, Pune, Maharashtra 411028' },
    { name: 'CloudSoft Solutions LLP', contactNumber: '02240123456', gstin: '27AAKFC9876P1ZW', registrationStatus: 'REGISTERED', address: '301, Andheri East, Mumbai, Maharashtra 400069' },
  ] as const;
  const vendors = [];
  for (const v of vendorInputs) vendors.push(await createVendor(vendorSchema.parse(v)));
  console.log(`  ${vendors.length} vendors`);

  // ---------- Expenses (15) - also creates 15 EXPENSE ledger transactions ----------
  const e = (
    d: number,
    description: string,
    category: ExpenseInput['category'],
    amount: number,
    paymentMode: ExpenseInput['paymentMode'],
    gstRate = 0,
    billReference: string | null = null,
  ): ExpenseInput => ({ date: daysAgo(d), description, category, amount, paymentMode, gstApplicable: gstRate > 0, gstRate, billReference });

  const expenseInputs: ExpenseInput[] = [
    e(165, 'Office rent - July', 'RENT', 45000, 'BANK', 18, 'RENT/JUL'),
    e(160, 'Electricity bill - MSEDCL', 'ELECTRICITY', 6230.5, 'UPI', 0, 'MSEB-88231'),
    e(150, 'Broadband - Airtel 300 Mbps', 'INTERNET', 2499, 'CARD', 18, 'AIR-77120'),
    e(135, 'Office rent - August', 'RENT', 45000, 'BANK', 18, 'RENT/AUG'),
    e(128, 'Client visit - cab fare', 'TRAVEL', 860, 'CASH'),
    e(110, 'Printer paper and pens', 'STATIONERY', 1340, 'CASH', 12, 'STN-501'),
    e(104, 'Office rent - September', 'RENT', 45000, 'BANK', 18, 'RENT/SEP'),
    e(95, 'AC servicing (2 units)', 'MAINTENANCE', 3200, 'UPI', 18, 'SRV-114'),
    e(80, 'Team lunch - project delivery', 'EMPLOYEE_EXPENSES', 5400, 'CARD', 5, 'RST-9921'),
    e(66, 'Train tickets - Mumbai client meeting', 'TRAVEL', 2150, 'UPI', 5, 'PNR-4521873'),
    e(52, 'Electricity bill - MSEDCL', 'ELECTRICITY', 7015, 'UPI', 0, 'MSEB-90412'),
    e(40, 'Courier charges', 'MISCELLANEOUS', 450, 'CASH'),
    e(25, 'Water purifier repair', 'MAINTENANCE', 1200, 'CASH'),
    e(12, 'Broadband - Airtel 300 Mbps', 'INTERNET', 2499, 'CARD', 18, 'AIR-80344'),
    e(4, 'Tea and snacks for office', 'EMPLOYEE_EXPENSES', 980, 'CASH'),
  ];
  for (const input of expenseInputs) await createExpense(expenseSchema.parse(input));
  console.log(`  ${expenseInputs.length} expenses (+ ledger entries)`);

  // ---------- Purchases (8): GST & non-GST, paid / partial / unpaid ----------
  const [sharma, technova, gupta, ramesh, cloudsoft] = vendors;
  const purchaseInputs = [
    // fully paid at purchase time
    { purchaseDate: daysAgo(170), vendorId: technova.id, invoiceNumber: 'TN/24-25/1182', category: 'IT_HARDWARE', taxableAmount: 128000, gstRate: 18,
      initialPayment: { amount: 151040, paymentMode: 'BANK' } },
    // partial now, topped up later below
    { purchaseDate: daysAgo(140), vendorId: gupta.id, invoiceNumber: 'GFH-0457', category: 'FURNITURE', taxableAmount: 62000, gstRate: 0,
      initialPayment: { amount: 30000, paymentMode: 'BANK' } },
    // non-GST, paid in cash
    { purchaseDate: daysAgo(118), vendorId: ramesh.id, invoiceNumber: 'RE-221', category: 'SUPPLIES', taxableAmount: 8450, gstRate: 0,
      initialPayment: { amount: 8450, paymentMode: 'CASH' } },
    // two instalments later (see transactions) - still partially paid
    { purchaseDate: daysAgo(90), vendorId: cloudsoft.id, invoiceNumber: 'CS-INV-2291', category: 'SOFTWARE', taxableAmount: 36000, gstRate: 18, initialPayment: null },
    // partial
    { purchaseDate: daysAgo(60), vendorId: sharma.id, invoiceNumber: 'SOS/1029', category: 'SUPPLIES', taxableAmount: 14500, gstRate: 12,
      initialPayment: { amount: 8000, paymentMode: 'UPI' } },
    // unpaid
    { purchaseDate: daysAgo(35), vendorId: technova.id, invoiceNumber: 'TN/24-25/1544', category: 'IT_HARDWARE', taxableAmount: 54500, gstRate: 18, initialPayment: null },
    // unpaid, non-GST
    { purchaseDate: daysAgo(20), vendorId: ramesh.id, invoiceNumber: 'RE-260', category: 'OFFICE_EQUIPMENT', taxableAmount: 4800, gstRate: 0, initialPayment: null },
    // paid by card
    { purchaseDate: daysAgo(8), vendorId: cloudsoft.id, invoiceNumber: 'CS-INV-2410', category: 'SERVICES', taxableAmount: 12000, gstRate: 18,
      initialPayment: { amount: 14160, paymentMode: 'CARD' } },
  ] as const;
  const purchases = [];
  for (const p of purchaseInputs) {
    purchases.push(await createPurchase(purchaseCreateSchema.parse(p)));
  }
  console.log(`  ${purchases.length} purchases`);

  // ---------- Other transactions: more payments, income, transfer, advance ----------
  const t = (d: number, type: TransactionInput['type'], description: string, paymentMode: TransactionInput['paymentMode'], amount: number,
    purchaseId: number | null = null, remarks: string | null = null): TransactionInput =>
    ({ date: daysAgo(d), type, description, paymentMode, amount, purchaseId, remarks });

  const txnInputs: TransactionInput[] = [
    t(150, 'INCOME', 'Client payment - Acme Corp (website project)', 'BANK', 250000, null, 'Invoice SRV-101'),
    t(100, 'PURCHASE_PAYMENT', 'Balance payment - furniture', 'BANK', 32000, purchases[1].id, 'Final settlement'),
    t(85, 'PURCHASE_PAYMENT', 'CloudSoft licence - 1st instalment', 'BANK', 20000, purchases[3].id),
    t(75, 'INCOME', 'Client payment - Bright Retail (app maintenance)', 'UPI', 85000, null, 'Invoice SRV-108'),
    t(55, 'PURCHASE_PAYMENT', 'CloudSoft licence - 2nd instalment', 'BANK', 12000, purchases[3].id, 'Rs 10,480 still due'),
    t(45, 'INTERNAL_TRANSFER', 'Transfer from current account to petty cash', 'BANK', 10000, null, 'Not an expense - money moved between own accounts'),
    t(30, 'ADVANCE', 'Salary advance - R. Patil', 'UPI', 15000, null, 'Recoverable from next salary - not an expense'),
    t(15, 'INCOME', 'Client payment - Acme Corp (phase 2)', 'BANK', 120000, null, 'Invoice SRV-115'),
  ];
  for (const input of txnInputs) await createTransaction(transactionSchema.parse(input));

  const counts = await prisma.transaction.groupBy({ by: ['type'], _count: true });
  console.log('  transactions:', Object.fromEntries(counts.map((c) => [c.type, c._count])));
  console.log('Seed complete.');
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
