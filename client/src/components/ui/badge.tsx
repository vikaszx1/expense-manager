import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { label } from '@/lib/format';
import type { PaymentStatus, TransactionType } from '@/lib/types';

const tones = {
  green: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  amber: 'bg-amber-50 text-amber-800 ring-amber-600/20',
  red: 'bg-red-50 text-red-700 ring-red-600/20',
  blue: 'bg-sky-50 text-sky-700 ring-sky-600/20',
  violet: 'bg-violet-50 text-violet-700 ring-violet-600/20',
  gray: 'bg-stone-100 text-stone-700 ring-stone-500/20',
};

export function Badge({ tone = 'gray', children }: { tone?: keyof typeof tones; children: ReactNode }) {
  return (
    <span className={cn('inline-flex items-center whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset', tones[tone])}>
      {children}
    </span>
  );
}

const statusTone: Record<PaymentStatus, keyof typeof tones> = { PAID: 'green', PARTIAL: 'amber', UNPAID: 'red' };
export const StatusBadge = ({ status }: { status: PaymentStatus }) => <Badge tone={statusTone[status]}>{label(status)}</Badge>;

const typeTone: Record<TransactionType, keyof typeof tones> = {
  INCOME: 'green',
  EXPENSE: 'red',
  PURCHASE_PAYMENT: 'blue',
  INTERNAL_TRANSFER: 'gray',
  ADVANCE: 'violet',
};
export const TypeBadge = ({ type }: { type: TransactionType }) => <Badge tone={typeTone[type]}>{label(type)}</Badge>;
