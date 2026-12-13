import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import type { z } from 'zod';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { PageHeader } from '@/components/PageHeader';
import { FilterBar, SearchInput, useFilters } from '@/components/Filters';
import { AmountSummary } from '@/components/AmountSummary';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Field } from '@/components/ui/field';
import { Input, Select } from '@/components/ui/input';
import { ConfirmDialog, Dialog, DialogFooter } from '@/components/ui/dialog';
import { Pagination, Table, TableState, TBody, Td, Th, THead, Tr } from '@/components/ui/table';
import { useDelete, useList, useSave } from '@/hooks/useResource';
import { useMeta } from '@/hooks/useMeta';
import { applyServerErrors } from '@/lib/forms';
import { formatDate, formatINR, label, todayISO } from '@/lib/format';
import { gstPreview } from '@/lib/gst';
import { expenseFormSchema, type ExpenseForm } from '@/lib/schemas';
import type { Expense } from '@/lib/types';

type Out = z.output<typeof expenseFormSchema>;

function ExpenseFormDialog({ expense, open, onClose }: { expense: Expense | null; open: boolean; onClose: () => void }) {
  const save = useSave<unknown>('expenses');
  const meta = useMeta();
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    setError,
    formState: { errors },
  } = useForm<ExpenseForm, unknown, Out>({
    resolver: zodResolver(expenseFormSchema),
    values: {
      date: expense?.date ?? todayISO(),
      description: expense?.description ?? '',
      category: expense?.category ?? ('' as ExpenseForm['category']),
      amount: expense?.amount ?? '',
      paymentMode: expense?.paymentMode ?? ('' as ExpenseForm['paymentMode']),
      gstApplicable: expense?.gstApplicable ?? false,
      gstRate: expense?.gstRate ?? 0,
      billReference: expense?.billReference ?? '',
    },
  });

  const gstOn = watch('gstApplicable');
  const preview = gstPreview(Number(watch('amount')), gstOn ? Number(watch('gstRate')) : 0);

  const onSubmit = (data: Out) =>
    save.mutate(
      {
        id: expense?.id,
        body: { ...data, gstRate: data.gstApplicable ? data.gstRate : 0, billReference: data.billReference || null },
      },
      { onSuccess: onClose, onError: (e) => applyServerErrors(e, setError) },
    );

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()} title={expense ? `Edit ${expense.expenseId}` : 'Add expense'}>
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Date" htmlFor="date" required error={errors.date?.message}>
            <Input id="date" type="date" max={todayISO()} aria-invalid={!!errors.date} {...register('date')} />
          </Field>
          <Field label="Category" htmlFor="category" required error={errors.category?.message}>
            <Select id="category" aria-invalid={!!errors.category} {...register('category')}>
              <option value="">Select…</option>
              {meta.expenseCategories.map((c) => (
                <option key={c} value={c}>
                  {label(c)}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label="Description" htmlFor="description" required error={errors.description?.message}>
          <Input id="description" placeholder="e.g. Office rent - December" aria-invalid={!!errors.description} {...register('description')} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Amount (before GST)" htmlFor="amount" required error={errors.amount?.message}>
            <Input id="amount" type="number" step="0.01" min="0" inputMode="decimal" aria-invalid={!!errors.amount} {...register('amount')} />
          </Field>
          <Field label="Payment mode" htmlFor="paymentMode" required error={errors.paymentMode?.message}>
            <Select id="paymentMode" aria-invalid={!!errors.paymentMode} {...register('paymentMode')}>
              <option value="">Select…</option>
              {meta.paymentModes.map((m) => (
                <option key={m} value={m}>
                  {label(m)}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <div className="grid items-start gap-4 sm:grid-cols-2">
          <fieldset className="space-y-1.5">
            <legend className="text-sm font-medium text-stone-700">GST applicable?</legend>
            <div className="flex h-9 items-center gap-4 text-sm">
              {[true, false].map((v) => (
                <label key={String(v)} className="flex items-center gap-2">
                  <input
                    type="radio"
                    className="accent-brand-700"
                    checked={gstOn === v}
                    onChange={() => {
                      setValue('gstApplicable', v);
                      if (!v) setValue('gstRate', 0);
                      else if (!Number(watch('gstRate'))) setValue('gstRate', 18);
                    }}
                  />
                  {v ? 'Yes' : 'No'}
                </label>
              ))}
            </div>
          </fieldset>
          <Field label="GST rate" htmlFor="gstRate" error={errors.gstRate?.message}>
            <Select id="gstRate" disabled={!gstOn} {...register('gstRate', { valueAsNumber: true })}>
              {meta.gstRates.map((r) => (
                <option key={r} value={r}>
                  {r}%
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label="Bill reference" htmlFor="billReference" hint="Optional - bill or receipt number" error={errors.billReference?.message}>
          <Input id="billReference" {...register('billReference')} />
        </Field>
        <AmountSummary
          rows={[
            { label: 'Amount', value: Number(watch('amount')) || 0 },
            { label: `GST${gstOn ? ` @ ${watch('gstRate')}%` : ''}`, value: preview.gst },
            { label: 'Total amount', value: preview.total, strong: true },
          ]}
        />
        <DialogFooter>
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={save.isPending}>
            {save.isPending ? 'Saving…' : expense ? 'Save changes' : 'Add expense'}
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}

export function ExpensesPage() {
  const { filters, set, reset, active, page, setPage } = useFilters({ search: '', category: '', paymentMode: '', from: '', to: '' });
  const { data, isLoading, error } = useList<Expense>('expenses', { ...filters, page });
  const del = useDelete('expenses');
  const meta = useMeta();
  const [editing, setEditing] = useState<Expense | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [deleting, setDeleting] = useState<Expense | null>(null);

  const openForm = (e: Expense | null) => {
    setEditing(e);
    setFormOpen(true);
  };

  return (
    <>
      <PageHeader
        title="Expenses"
        description="Day-to-day running costs. GST and totals are calculated automatically."
        action={
          <Button onClick={() => openForm(null)}>
            <Plus /> Add expense
          </Button>
        }
      />
      <Card>
        <FilterBar onReset={reset} active={active}>
          <SearchInput value={filters.search} onChange={(v) => set('search', v)} placeholder="Search description or bill…" />
          <Select aria-label="Category" className="w-auto" value={filters.category} onChange={(e) => set('category', e.target.value)}>
            <option value="">All categories</option>
            {meta.expenseCategories.map((c) => (
              <option key={c} value={c}>
                {label(c)}
              </option>
            ))}
          </Select>
          <Select aria-label="Payment mode" className="w-auto" value={filters.paymentMode} onChange={(e) => set('paymentMode', e.target.value)}>
            <option value="">All modes</option>
            {meta.paymentModes.map((m) => (
              <option key={m} value={m}>
                {label(m)}
              </option>
            ))}
          </Select>
          <Input aria-label="From date" type="date" className="w-auto" value={filters.from} onChange={(e) => set('from', e.target.value)} />
          <Input aria-label="To date" type="date" className="w-auto" value={filters.to} onChange={(e) => set('to', e.target.value)} />
        </FilterBar>
        <Table>
          <THead>
            <tr>
              <Th>ID</Th>
              <Th>Date</Th>
              <Th>Description</Th>
              <Th>Category</Th>
              <Th>Mode</Th>
              <Th className="text-right">Amount</Th>
              <Th className="text-right">GST</Th>
              <Th className="text-right">Total</Th>
              <Th className="w-24" />
            </tr>
          </THead>
          <TBody>
            <TableState colSpan={9} loading={isLoading} error={error} empty={data?.data.length === 0} emptyText="No expenses match these filters" />
            {data?.data.map((e) => (
              <Tr key={e.id}>
                <Td className="whitespace-nowrap font-mono text-xs text-stone-500">{e.expenseId}</Td>
                <Td className="whitespace-nowrap">{formatDate(e.date)}</Td>
                <Td>
                  <p className="font-medium text-stone-900">{e.description}</p>
                  {e.billReference && <p className="text-xs text-stone-500">Bill: {e.billReference}</p>}
                </Td>
                <Td>
                  <Badge>{label(e.category)}</Badge>
                </Td>
                <Td>{label(e.paymentMode)}</Td>
                <Td className="num text-right">{formatINR(e.amount)}</Td>
                <Td className="num text-right text-stone-500">
                  {e.gstApplicable ? (
                    <>
                      {formatINR(e.gstAmount)}
                      <span className="block text-[11px]">@ {e.gstRate}%</span>
                    </>
                  ) : (
                    'No GST'
                  )}
                </Td>
                <Td className="num text-right font-semibold">{formatINR(e.totalAmount)}</Td>
                <Td>
                  <div className="flex justify-end gap-1">
                    <Button variant="ghost" size="icon" aria-label={`Edit ${e.expenseId}`} onClick={() => openForm(e)}>
                      <Pencil />
                    </Button>
                    <Button variant="ghost" size="icon" aria-label={`Delete ${e.expenseId}`} onClick={() => setDeleting(e)}>
                      <Trash2 className="text-red-600" />
                    </Button>
                  </div>
                </Td>
              </Tr>
            ))}
          </TBody>
        </Table>
        {data && <Pagination page={page} totalPages={data.meta.totalPages} total={data.meta.total} onPage={setPage} />}
      </Card>

      <ExpenseFormDialog expense={editing} open={formOpen} onClose={() => setFormOpen(false)} />
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete ${deleting?.expenseId}?`}
        description={`"${deleting?.description}" (${deleting ? formatINR(deleting.totalAmount) : ''}) and its ledger entry will be removed.`}
        pending={del.isPending}
        onConfirm={() => deleting && del.mutate(deleting.id, { onSettled: () => setDeleting(null) })}
      />
    </>
  );
}
