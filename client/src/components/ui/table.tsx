import type { ComponentProps, ReactNode } from 'react';
import { ChevronLeft, ChevronRight, Inbox } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from './button';

export function Table({ className, ...props }: ComponentProps<'table'>) {
  return (
    <div className="overflow-x-auto">
      <table className={cn('w-full text-left text-sm', className)} {...props} />
    </div>
  );
}
export const THead = (p: ComponentProps<'thead'>) => (
  <thead className="border-b border-stone-200 bg-stone-50/80 text-xs font-medium uppercase tracking-wide text-stone-500" {...p} />
);
export const Th = ({ className, ...p }: ComponentProps<'th'>) => <th className={cn('px-4 py-2.5 font-medium', className)} {...p} />;
export const TBody = (p: ComponentProps<'tbody'>) => <tbody className="divide-y divide-stone-100" {...p} />;
export const Tr = ({ className, ...p }: ComponentProps<'tr'>) => (
  <tr className={cn('transition-colors hover:bg-stone-50/70', className)} {...p} />
);
export const Td = ({ className, ...p }: ComponentProps<'td'>) => <td className={cn('px-4 py-3 align-middle', className)} {...p} />;

/** Loading / empty / error states rendered as a full-width row. */
export function TableState({
  colSpan,
  loading,
  error,
  empty,
  emptyText = 'No records found',
}: {
  colSpan: number;
  loading?: boolean;
  error?: Error | null;
  empty?: boolean;
  emptyText?: ReactNode;
}) {
  if (loading)
    return (
      <>
        {Array.from({ length: 5 }).map((_, i) => (
          <tr key={i}>
            <td colSpan={colSpan} className="px-4 py-3">
              <div className="h-5 animate-pulse rounded bg-stone-100" />
            </td>
          </tr>
        ))}
      </>
    );
  if (error)
    return (
      <tr>
        <td colSpan={colSpan} className="px-4 py-10 text-center text-sm text-red-600">
          {error.message}
        </td>
      </tr>
    );
  if (empty)
    return (
      <tr>
        <td colSpan={colSpan} className="px-4 py-12 text-center">
          <Inbox className="mx-auto mb-2 size-8 text-stone-300" />
          <p className="text-sm text-stone-500">{emptyText}</p>
        </td>
      </tr>
    );
  return null;
}

export function Pagination({
  page,
  totalPages,
  total,
  onPage,
}: {
  page: number;
  totalPages: number;
  total: number;
  onPage: (p: number) => void;
}) {
  return (
    <div className="flex items-center justify-between border-t border-stone-100 px-4 py-3 text-sm text-stone-500">
      <span>
        {total} record{total === 1 ? '' : 's'}
      </span>
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="icon" aria-label="Previous page" disabled={page <= 1} onClick={() => onPage(page - 1)}>
          <ChevronLeft />
        </Button>
        <span className="num">
          Page {page} of {totalPages}
        </span>
        <Button variant="ghost" size="icon" aria-label="Next page" disabled={page >= totalPages} onClick={() => onPage(page + 1)}>
          <ChevronRight />
        </Button>
      </div>
    </div>
  );
}
