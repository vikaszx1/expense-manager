export type PaymentMode = 'CASH' | 'UPI' | 'BANK' | 'CARD';
export type PaymentStatus = 'PAID' | 'PARTIAL' | 'UNPAID';
export type RegistrationStatus = 'REGISTERED' | 'UNREGISTERED' | 'COMPOSITION';
export type TransactionType = 'INCOME' | 'EXPENSE' | 'PURCHASE_PAYMENT' | 'INTERNAL_TRANSFER' | 'ADVANCE';
export type ExpenseCategory =
  | 'RENT'
  | 'ELECTRICITY'
  | 'INTERNET'
  | 'TRAVEL'
  | 'STATIONERY'
  | 'MAINTENANCE'
  | 'EMPLOYEE_EXPENSES'
  | 'MISCELLANEOUS';
export type PurchaseCategory =
  | 'OFFICE_EQUIPMENT'
  | 'IT_HARDWARE'
  | 'SOFTWARE'
  | 'FURNITURE'
  | 'SUPPLIES'
  | 'SERVICES'
  | 'OTHER';

export interface Paginated<T> {
  data: T[];
  meta: { page: number; pageSize: number; total: number; totalPages: number };
}

export interface Vendor {
  id: number;
  vendorId: string;
  name: string;
  contactNumber: string;
  gstin: string | null;
  registrationStatus: RegistrationStatus;
  address: string;
  purchaseCount?: number;
}

export interface Expense {
  id: number;
  expenseId: string;
  date: string;
  description: string;
  category: ExpenseCategory;
  amount: number;
  paymentMode: PaymentMode;
  gstApplicable: boolean;
  gstRate: number;
  gstAmount: number;
  totalAmount: number;
  billReference: string | null;
}

export interface Transaction {
  id: number;
  transactionId: string;
  date: string;
  type: TransactionType;
  description: string;
  reference: string | null;
  purchaseId: number | null;
  expenseId: number | null;
  paymentMode: PaymentMode;
  amount: number;
  remarks: string | null;
  readOnly: boolean;
}

export interface Purchase {
  id: number;
  purchaseId: string;
  purchaseDate: string;
  vendorId: number;
  vendorName?: string;
  invoiceNumber: string;
  category: PurchaseCategory;
  taxableAmount: number;
  gstRate: number;
  gstAmount: number;
  invoiceTotal: number;
  amountPaid: number;
  balanceDue: number;
  paymentStatus: PaymentStatus;
  payments?: Transaction[];
}

export interface Dashboard {
  summary: {
    totalExpenses: number;
    totalPurchases: number;
    totalPaid: number;
    totalOutstanding: number;
    totalIncome: number;
    expenseCount: number;
    purchaseCount: number;
    gstPaidOnExpenses: number;
    gstPaidOnPurchases: number;
  };
  paidBreakdown: { expenses: number; purchasePayments: number };
  nonExpenseOutflows: { internalTransfers: number; advances: number };
  expensesByMode: { cash: number; online: number; byMode: { mode: PaymentMode; amount: number; count: number }[] };
  purchasesByGst: {
    gst: { count: number; amount: number; gstAmount: number };
    nonGst: { count: number; amount: number };
  };
  expensesByCategory: { category: ExpenseCategory; amount: number; count: number }[];
  purchasesByStatus: { status: PaymentStatus; count: number; invoiceTotal: number; balanceDue: number }[];
  monthlyTrend: { month: string; expenses: number; purchases: number }[];
  topOutstanding: { id: number; invoiceNumber: string; vendorName: string; balanceDue: number; paymentStatus: PaymentStatus }[];
}
