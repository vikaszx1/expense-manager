const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2 });
const inrShort = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
const inrCompact = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', notation: 'compact', maximumFractionDigits: 1 });

export const formatINR = (n: number) => inr.format(n);
export const formatINRShort = (n: number) => inrShort.format(n);
export const formatINRCompact = (n: number) => inrCompact.format(n);

export function formatDate(iso: string) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function formatMonth(yyyyMm: string) {
  const [y, m] = yyyyMm.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });
}

export const todayISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** ENUM_VALUE -> "Enum value" */
export const humanize = (v: string) => v.charAt(0) + v.slice(1).toLowerCase().replace(/_/g, ' ');

export const LABELS: Record<string, string> = {
  UPI: 'UPI',
  BANK: 'Bank',
  CARD: 'Card',
  CASH: 'Cash',
  IT_HARDWARE: 'IT hardware',
  PURCHASE_PAYMENT: 'Purchase payment',
  INTERNAL_TRANSFER: 'Internal transfer',
  EMPLOYEE_EXPENSES: 'Employee expenses',
};
export const label = (v: string) => LABELS[v] ?? humanize(v);
