import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { AlertCircle, ArrowRight, CircleCheck, Clock, CircleDashed } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { PageHeader } from '@/components/PageHeader';
import { Card, CardHeader } from '@/components/ui/card';
import { StatusBadge } from '@/components/ui/badge';
import { api } from '@/lib/api';
import { formatINR, formatINRCompact, formatINRShort, formatMonth, label } from '@/lib/format';
import { AXIS_TEXT, GRID, SERIES } from '@/lib/chartColors';
import type { Dashboard, PaymentStatus } from '@/lib/types';
import { cn } from '@/lib/utils';

function StatTile({ label: l, value, sub, accent }: { label: string; value: number; sub: React.ReactNode; accent?: 'red' }) {
  return (
    <Card className="px-5 py-4">
      <p className="text-sm font-medium text-stone-500">{l}</p>
      <p className={cn('num mt-1 text-2xl font-semibold tracking-tight', accent === 'red' ? 'text-red-700' : 'text-stone-900')}>
        {formatINRShort(value)}
      </p>
      <p className="mt-1 text-xs text-stone-500">{sub}</p>
    </Card>
  );
}

/** Two-part share bar with both parts labelled directly (no colour-only identity). */
function SplitBar({ parts }: { parts: { name: string; value: number; color: string; note?: string }[] }) {
  const total = parts.reduce((s, p) => s + p.value, 0) || 1;
  return (
    <div className="space-y-4">
      <div className="flex h-3 gap-0.5 overflow-hidden rounded-full bg-stone-100" role="img" aria-label={parts.map((p) => `${p.name} ${formatINR(p.value)}`).join(', ')}>
        {parts.map((p) =>
          p.value > 0 ? <div key={p.name} title={`${p.name}: ${formatINR(p.value)}`} style={{ width: `${(p.value / total) * 100}%`, background: p.color }} /> : null,
        )}
      </div>
      <div className="grid grid-cols-2 gap-4">
        {parts.map((p) => (
          <div key={p.name}>
            <p className="flex items-center gap-2 text-xs font-medium text-stone-600">
              <span className="size-2.5 rounded-sm" style={{ background: p.color }} />
              {p.name} · {Math.round((p.value / total) * 100)}%
            </p>
            <p className="num mt-1 text-lg font-semibold text-stone-900">{formatINR(p.value)}</p>
            {p.note && <p className="text-xs text-stone-500">{p.note}</p>}
          </div>
        ))}
      </div>
    </div>
  );
}

function ChartTooltip({ active, payload, title }: { active?: boolean; payload?: { name: string; value: number; color: string }[]; title?: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs shadow-lg">
      {title && <p className="mb-1 font-semibold text-stone-900">{title}</p>}
      {payload.map((p) => (
        <p key={p.name} className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-stone-600">
            <span className="size-2 rounded-sm" style={{ background: p.color }} />
            {p.name}
          </span>
          <span className="num font-medium text-stone-900">{formatINR(p.value)}</span>
        </p>
      ))}
    </div>
  );
}

const STATUS_ICON: Record<PaymentStatus, typeof CircleCheck> = { PAID: CircleCheck, PARTIAL: Clock, UNPAID: CircleDashed };

export function DashboardPage() {
  const { data, isLoading, error } = useQuery({
    queryKey: ['dashboard'],
    queryFn: () => api.get<{ data: Dashboard }>('/dashboard').then((r) => r.data),
  });

  if (error)
    return (
      <Card className="flex items-center gap-3 p-6 text-sm text-red-700">
        <AlertCircle className="size-5" /> {error.message}
      </Card>
    );

  if (isLoading || !data)
    return (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className={cn('animate-pulse rounded-xl bg-stone-200/60', i < 4 ? 'h-28' : 'h-64 sm:col-span-2')} />
        ))}
      </div>
    );

  const { summary: s } = data;
  const maxCategory = Math.max(...data.expensesByCategory.map((c) => c.amount), 1);
  const statusOrder: PaymentStatus[] = ['PAID', 'PARTIAL', 'UNPAID'];

  return (
    <>
      <PageHeader title="Dashboard" description="All figures are calculated live from the database." />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile label="Total expenses" value={s.totalExpenses} sub={`${s.expenseCount} expenses · incl. GST`} />
        <StatTile label="Total purchases" value={s.totalPurchases} sub={`${s.purchaseCount} invoices · incl. GST`} />
        <StatTile
          label="Total amount paid"
          value={s.totalPaid}
          sub={`Expenses ${formatINRCompact(data.paidBreakdown.expenses)} + purchases ${formatINRCompact(data.paidBreakdown.purchasePayments)}`}
        />
        <StatTile label="Outstanding payments" value={s.totalOutstanding} sub="Balance due to vendors" accent="red" />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader title="Expenses vs purchases" description="Last 6 months, incl. GST" />
          <div className="flex gap-4 px-5 pt-3 text-xs text-stone-600">
            <span className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm" style={{ background: SERIES.one }} /> Expenses
            </span>
            <span className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm" style={{ background: SERIES.two }} /> Purchases
            </span>
          </div>
          <div className="h-80 px-2 pb-4 pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.monthlyTrend} barGap={2} barCategoryGap="28%">
                <CartesianGrid vertical={false} stroke={GRID} />
                <XAxis dataKey="month" tickFormatter={formatMonth} tick={{ fill: AXIS_TEXT, fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis tickFormatter={(v: number) => formatINRCompact(v)} tick={{ fill: AXIS_TEXT, fontSize: 12 }} axisLine={false} tickLine={false} width={64} />
                <Tooltip
                  cursor={{ fill: '#f5f5f4' }}
                  content={({ active, payload, label: m }) => (
                    <ChartTooltip
                      active={active}
                      title={m ? formatMonth(String(m)) : undefined}
                      payload={payload?.map((p) => ({ name: String(p.name), value: Number(p.value), color: String(p.color) }))}
                    />
                  )}
                />
                <Bar dataKey="expenses" name="Expenses" fill={SERIES.one} radius={[4, 4, 0, 0]} maxBarSize={28} />
                <Bar dataKey="purchases" name="Purchases" fill={SERIES.two} radius={[4, 4, 0, 0]} maxBarSize={28} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader
            title="Expenses by category"
            description="Total incl. GST"
            action={
              <Link to="/expenses" className="text-xs font-medium text-brand-700 hover:underline">
                View all
              </Link>
            }
          />
          <ul className="space-y-3 px-5 py-4">
            {data.expensesByCategory.map((c) => (
              <li key={c.category} title={`${label(c.category)}: ${formatINR(c.amount)} (${c.count})`}>
                <div className="mb-1 flex justify-between text-sm">
                  <span className="text-stone-700">{label(c.category)}</span>
                  <span className="num font-medium text-stone-900">{formatINR(c.amount)}</span>
                </div>
                <div className="h-2 rounded-full bg-stone-100">
                  <div className="h-2 rounded-full" style={{ width: `${(c.amount / maxCategory) * 100}%`, background: SERIES.one }} />
                </div>
              </li>
            ))}
            {data.expensesByCategory.length === 0 && <li className="text-sm text-stone-500">No expenses yet</li>}
          </ul>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Cash vs online expenses" description="Online = UPI, bank and card" />
          <div className="px-5 py-5">
            <SplitBar
              parts={[
                { name: 'Online', value: data.expensesByMode.online, color: SERIES.one, note: data.expensesByMode.byMode.filter((m) => m.mode !== 'CASH').map((m) => `${label(m.mode)} ${formatINRCompact(m.amount)}`).join(' · ') },
                { name: 'Cash', value: data.expensesByMode.cash, color: SERIES.two, note: `${data.expensesByMode.byMode.find((m) => m.mode === 'CASH')?.count ?? 0} cash expenses` },
              ]}
            />
          </div>
        </Card>
        <Card>
          <CardHeader title="GST vs non-GST purchases" description="Invoice totals" />
          <div className="px-5 py-5">
            <SplitBar
              parts={[
                { name: 'With GST', value: data.purchasesByGst.gst.amount, color: SERIES.one, note: `${data.purchasesByGst.gst.count} invoices · GST ${formatINR(data.purchasesByGst.gst.gstAmount)}` },
                { name: 'Without GST', value: data.purchasesByGst.nonGst.amount, color: SERIES.two, note: `${data.purchasesByGst.nonGst.count} invoices` },
              ]}
            />
          </div>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader title="Purchase payment status" />
          <ul className="divide-y divide-stone-100">
            {statusOrder.map((st) => {
              const row = data.purchasesByStatus.find((r) => r.status === st);
              const Icon = STATUS_ICON[st];
              return (
                <li key={st} className="flex items-center justify-between px-5 py-3">
                  <span className="flex items-center gap-3">
                    <Icon className="size-4 text-stone-400" />
                    <StatusBadge status={st} />
                    <span className="num text-sm text-stone-600">{row?.count ?? 0}</span>
                  </span>
                  <span className="num text-sm text-stone-700">
                    {st === 'PAID' ? formatINR(row?.invoiceTotal ?? 0) : `${formatINR(row?.balanceDue ?? 0)} due`}
                  </span>
                </li>
              );
            })}
          </ul>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader
            title="Largest outstanding invoices"
            action={
              <Link to="/purchases" className="flex items-center gap-1 text-xs font-medium text-brand-700 hover:underline">
                Purchases <ArrowRight className="size-3" />
              </Link>
            }
          />
          <ul className="divide-y divide-stone-100">
            {data.topOutstanding.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-4 px-5 py-3 text-sm">
                <div>
                  <p className="font-medium text-stone-900">{p.vendorName}</p>
                  <p className="text-xs text-stone-500">{p.invoiceNumber}</p>
                </div>
                <div className="flex items-center gap-3">
                  <StatusBadge status={p.paymentStatus} />
                  <span className="num w-28 text-right font-semibold text-red-700">{formatINR(p.balanceDue)}</span>
                </div>
              </li>
            ))}
            {data.topOutstanding.length === 0 && <li className="px-5 py-6 text-center text-sm text-stone-500">Nothing outstanding 🎉</li>}
          </ul>
        </Card>
      </div>

      <Card className="mt-4 grid gap-4 px-5 py-4 text-sm sm:grid-cols-3">
        <div>
          <p className="text-stone-500">Income received</p>
          <p className="num font-semibold text-emerald-700">{formatINR(s.totalIncome)}</p>
        </div>
        <div>
          <p className="text-stone-500">Internal transfers</p>
          <p className="num font-semibold text-stone-900">{formatINR(data.nonExpenseOutflows.internalTransfers)}</p>
        </div>
        <div>
          <p className="text-stone-500">Advances given</p>
          <p className="num font-semibold text-stone-900">{formatINR(data.nonExpenseOutflows.advances)}</p>
        </div>
        <p className="text-xs text-stone-500 sm:col-span-3">
          Internal transfers and advances are tracked in Transactions but are not business expenses, so they are excluded from the totals above.
        </p>
      </Card>
    </>
  );
}
