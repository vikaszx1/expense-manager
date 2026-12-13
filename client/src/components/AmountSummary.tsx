import { formatINR } from '@/lib/format';
import { cn } from '@/lib/utils';

/** Read-only breakdown shown under money forms (live preview of server calculation). */
export function AmountSummary({ rows, className }: { rows: { label: string; value: number; strong?: boolean }[]; className?: string }) {
  return (
    <dl className={cn('space-y-1.5 rounded-lg bg-brand-50/60 px-4 py-3 text-sm ring-1 ring-brand-100', className)}>
      {rows.map((r) => (
        <div key={r.label} className={cn('flex justify-between', r.strong && 'border-t border-brand-100 pt-1.5 font-semibold text-stone-900')}>
          <dt className={r.strong ? '' : 'text-stone-600'}>{r.label}</dt>
          <dd className="num">{formatINR(r.value)}</dd>
        </div>
      ))}
    </dl>
  );
}
