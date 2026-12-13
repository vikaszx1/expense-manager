import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import {
  EXPENSE_CATEGORIES,
  GST_RATES,
  MANUAL_TRANSACTION_TYPES,
  PAYMENT_MODES,
  PURCHASE_CATEGORIES,
  REGISTRATION_STATUSES,
  TRANSACTION_TYPES,
} from '@/lib/schemas';

/** Dropdown options as served by GET /api/meta. */
export interface Meta {
  expenseCategories: string[];
  purchaseCategories: string[];
  paymentModes: string[];
  transactionTypes: string[];
  manualTransactionTypes: string[];
  gstRates: number[];
  registrationStatuses: string[];
}

/**
 * Used only until /api/meta has loaded (or if it fails), so forms never
 * render with empty dropdowns. The server's list always wins.
 */
const FALLBACK: Meta = {
  expenseCategories: [...EXPENSE_CATEGORIES],
  purchaseCategories: [...PURCHASE_CATEGORIES],
  paymentModes: [...PAYMENT_MODES],
  transactionTypes: [...TRANSACTION_TYPES],
  manualTransactionTypes: [...MANUAL_TRANSACTION_TYPES],
  gstRates: [...GST_RATES],
  registrationStatuses: [...REGISTRATION_STATUSES],
};

/**
 * Dropdown options (categories, payment modes, GST rates, ...) from the server,
 * so a change on the server (e.g. a new GST slab) shows up in every form.
 * Fetched once per session.
 */
export function useMeta(): Meta {
  const { data } = useQuery({
    queryKey: ['meta'],
    queryFn: () => api.get<{ data: Meta }>('/meta').then((r) => r.data),
    staleTime: Infinity,
  });
  return data ?? FALLBACK;
}
