import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import type { z } from 'zod';
import { Eye, Pencil, Plus, Trash2, Wallet } from 'lucide-react';
import { PageHeader } from '@/components/PageHeader';
import { FilterBar, SearchInput, useFilters } from '@/components/Filters';
import { AmountSummary } from '@/components/AmountSummary';
import { TransactionFormDialog } from '@/components/TransactionFormDialog';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { StatusBadge } from '@/components/ui/badge';
import { Field } from '@/components/ui/field';
import { Input, Select } from '@/components/ui/input';
import { ConfirmDialog, Dialog, DialogFooter } from '@/components/ui/dialog';
import { Pagination, Table, TableState, TBody, Td, Th, THead, Tr } from '@/components/ui/table';
import { useDelete, useItem, useList, useSave } from '@/hooks/useResource';
import { useMeta } from '@/hooks/useMeta';
import { applyServerErrors } from '@/lib/forms';
import { formatDate, formatINR, label, todayISO } from '@/lib/format';
import { gstPreview, statusPreview } from '@/lib/gst';
import { purchaseFormSchema, type PurchaseForm } from '@/lib/schemas';
import type { Purchase, Transaction, Vendor } from '@/lib/types';

type Out = z.output<typeof purchaseFormSchema>;

function PurchaseFormDialog({ purchase, open, onClose }: { purchase: Purchase | null; open: boolean; onClose: () => void }) {
  const save = useSave<unknown>('purchases');
  const meta = useMeta();
  const vendors = useList<Vendor>('vendors', { pageSize: 100 });
  const {
    register,
    handleSubmit,
    watch,
    setError,
    formState: { errors },
  } = useForm<PurchaseForm, unknown, Out>({
    resolver: zodResolver(purchaseFormSchema),
    values: {
      purchaseDate: purchase?.purchaseDate ?? todayISO(),
      vendorId: purchase?.vendorId ?? 0,
      invoiceNumber: purchase?.invoiceNumber ?? '',
      category: purchase?.category ?? ('' as PurchaseForm['category']),
      taxableAmount: purchase?.taxableAmount ?? '',
      gstRate: purchase?.gstRate ?? 18,
      payNow: false,
      initialAmount: 0,
      initialMode: 'BANK',
    },
  });

  const rate = Number(watch('gstRate'));
  const preview = gstPreview(Number(watch('taxableAmount')), rate);
  const payNow = watch('payNow');
  const paid = purchase ? purchase.amountPaid : payNow ? Number(watch('initialAmount')) || 0 : 0;

  const onSubmit = (d: Out) => {
    if (!purchase && d.payNow && d.initialAmount > preview.total) {
      setError('initialAmount', { message: `Cannot exceed invoice total ${formatINR(preview.total)}` });
      return;
    }
    const body = {
      purchaseDate: d.purchaseDate,
      vendorId: d.vendorId,
      invoiceNumber: d.invoiceNumber,
      category: d.category,
      taxableAmount: d.taxableAmount,
      gstRate: d.gstRate,
      ...(!purchase && {
        initialPayment: d.payNow ? { amount: d.initialAmount, paymentMode: d.initialMode, date: d.purchaseDate } : null,
      }),
    };
    save.mutate(
      { id: purchase?.id, body },
      { onSuccess: onClose, onError: (e) => applyServerErrors(e, setError, { 'initialPayment.amount': 'initialAmount' }) },
    );
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()} title={purchase ? `Edit ${purchase.purchaseId}` : 'Add purchase'} wide>
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Vendor" htmlFor="vendorId" required error={errors.vendorId?.message}>
            <Select id="vendorId" aria-invalid={!!errors.vendorId} {...register('vendorId')}>
              <option value={0}>Select vendor…</option>
              {vendors.data?.data.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Purchase date" htmlFor="purchaseDate" required error={errors.purchaseDate?.message}>
            <Input id="purchaseDate" type="date" max={todayISO()} aria-invalid={!!errors.purchaseDate} {...register('purchaseDate')} />
          </Field>
          <Field label="Invoice number" htmlFor="invoiceNumber" required error={errors.invoiceNumber?.message}>
            <Input id="invoiceNumber" aria-invalid={!!errors.invoiceNumber} {...register('invoiceNumber')} />
          </Field>
          <Field label="Category" htmlFor="pcategory" required error={errors.category?.message}>
            <Select id="pcategory" aria-invalid={!!errors.category} {...register('category')}>
              <option value="">Select…</option>
              {meta.purchaseCategories.map((c) => (
                <option key={c} value={c}>
                  {label(c)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Taxable amount" htmlFor="taxableAmount" required error={errors.taxableAmount?.message}>
            <Input id="taxableAmount" type="number" step="0.01" min="0" inputMode="decimal" aria-invalid={!!errors.taxableAmount} {...register('taxableAmount')} />
          </Field>
          <Field label="GST rate" htmlFor="pgstRate" hint="Choose 0% for purchases without GST" error={errors.gstRate?.message}>
            <Select id="pgstRate" {...register('gstRate', { valueAsNumber: true })}>
              {meta.gstRates.map((r) => (
                <option key={r} value={r}>
                  {r === 0 ? 'No GST (0%)' : `${r}%`}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        {purchase ? (
          <p className="rounded-lg bg-stone-50 px-4 py-3 text-sm text-stone-600 ring-1 ring-stone-200">
            {formatINR(purchase.amountPaid)} has been paid through recorded payments. Payments are managed from the purchase’s payment
            history or the Transactions page.
          </p>
        ) : (
          <div className="space-y-3 rounded-lg ring-1 ring-stone-200 p-4">
            <label className="flex items-center gap-2 text-sm font-medium text-stone-700">
              <input type="checkbox" className="size-4 accent-brand-700" {...register('payNow')} />
              Record a payment now
            </label>
            {payNow && (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Amount paid" htmlFor="initialAmount" required error={errors.initialAmount?.message}>
                  <Input id="initialAmount" type="number" step="0.01" min="0" aria-invalid={!!errors.initialAmount} {...register('initialAmount')} />
                </Field>
                <Field label="Payment mode" htmlFor="initialMode" required>
                  <Select id="initialMode" {...register('initialMode')}>
                    {meta.paymentModes.map((m) => (
                      <option key={m} value={m}>
                        {label(m)}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>
            )}
            <p className="text-xs text-stone-500">Every payment is stored as a transaction linked to this purchase.</p>
          </div>
        )}

        <AmountSummary
          rows={[
            { label: 'Taxable amount', value: Number(watch('taxableAmount')) || 0 },
            { label: `GST @ ${rate || 0}%`, value: preview.gst },
            { label: 'Invoice total', value: preview.total },
            { label: 'Amount paid', value: paid },
            { label: 'Balance due', value: Math.max(0, preview.total - paid), strong: true },
          ]}
        />
        {preview.total > 0 && (
          <p className="flex items-center gap-2 text-xs text-stone-500">
            Payment status: <StatusBadge status={statusPreview(preview.total, paid)} />
          </p>
        )}

        <DialogFooter>
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={save.isPending}>
            {save.isPending ? 'Saving…' : purchase ? 'Save changes' : 'Add purchase'}
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}

function PurchaseDetailDialog({ id, onClose, onPay }: { id: number | null; onClose: () => void; onPay: (p: Purchase) => void }) {
  const { data: p, isLoading } = useItem<Purchase>('purchases', id);
  const delPayment = useDelete('transactions');
  const [deleting, setDeleting] = useState<Transaction | null>(null);

  return (
    <Dialog open={id !== null} onOpenChange={(o) => !o && onClose()} title={p ? `${p.purchaseId} · ${p.invoiceNumber}` : 'Purchase'} description={p?.vendorName} wide>
      {isLoading || !p ? (
        <div className="h-40 animate-pulse rounded-lg bg-stone-100" />
      ) : (
        <div className="space-y-5">
          <div className="grid gap-3 text-sm sm:grid-cols-3">
            <div>
              <p className="text-xs text-stone-500">Date</p>
              <p className="font-medium">{formatDate(p.purchaseDate)}</p>
            </div>
            <div>
              <p className="text-xs text-stone-500">Category</p>
              <p className="font-medium">{label(p.category)}</p>
            </div>
            <div>
              <p className="text-xs text-stone-500">Status</p>
              <StatusBadge status={p.paymentStatus} />
            </div>
          </div>
          <AmountSummary
            rows={[
              { label: 'Taxable amount', value: p.taxableAmount },
              { label: `GST @ ${p.gstRate}%`, value: p.gstAmount },
              { label: 'Invoice total', value: p.invoiceTotal },
              { label: 'Amount paid', value: p.amountPaid },
              { label: 'Balance due', value: p.balanceDue, strong: true },
            ]}
          />
          <div>
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-sm font-semibold">Payment history</h3>
              {p.balanceDue > 0 && (
                <Button size="sm" onClick={() => onPay(p)}>
                  <Wallet /> Record payment
                </Button>
              )}
            </div>
            <div className="rounded-lg ring-1 ring-stone-200">
              <Table>
                <THead>
                  <tr>
                    <Th>Txn</Th>
                    <Th>Date</Th>
                    <Th>Mode</Th>
                    <Th className="text-right">Amount</Th>
                    <Th className="w-12" />
                  </tr>
                </THead>
                <TBody>
                  <TableState colSpan={5} empty={!p.payments?.length} emptyText="No payments recorded yet" />
                  {p.payments?.map((t) => (
                    <Tr key={t.id}>
                      <Td className="whitespace-nowrap font-mono text-xs text-stone-500">{t.transactionId}</Td>
                      <Td>{formatDate(t.date)}</Td>
                      <Td>{label(t.paymentMode)}</Td>
                      <Td className="num text-right font-medium">{formatINR(t.amount)}</Td>
                      <Td>
                        <Button variant="ghost" size="icon" aria-label={`Delete ${t.transactionId}`} onClick={() => setDeleting(t)}>
                          <Trash2 className="text-red-600" />
                        </Button>
                      </Td>
                    </Tr>
                  ))}
                </TBody>
              </Table>
            </div>
          </div>
        </div>
      )}
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete payment ${deleting?.transactionId}?`}
        description={`${deleting ? formatINR(deleting.amount) : ''} will be removed and the balance due will go up by the same amount.`}
        pending={delPayment.isPending}
        onConfirm={() => deleting && delPayment.mutate(deleting.id, { onSettled: () => setDeleting(null) })}
      />
    </Dialog>
  );
}

export function PurchasesPage() {
  const { filters, set, reset, active, page, setPage } = useFilters({ search: '', vendorId: '', paymentStatus: '', gst: '' });
  const { data, isLoading, error } = useList<Purchase>('purchases', { ...filters, page });
  const vendors = useList<Vendor>('vendors', { pageSize: 100 });
  const del = useDelete('purchases');
  const [editing, setEditing] = useState<Purchase | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [viewId, setViewId] = useState<number | null>(null);
  const [paying, setPaying] = useState<Purchase | null>(null);
  const [deleting, setDeleting] = useState<Purchase | null>(null);

  const openForm = (p: Purchase | null) => {
    setEditing(p);
    setFormOpen(true);
  };

  return (
    <>
      <PageHeader
        title="Purchases"
        description="Vendor invoices. GST, totals, balance and payment status update automatically as payments are recorded."
        action={
          <Button onClick={() => openForm(null)}>
            <Plus /> Add purchase
          </Button>
        }
      />
      <Card>
        <FilterBar onReset={reset} active={active}>
          <SearchInput value={filters.search} onChange={(v) => set('search', v)} placeholder="Search invoice or vendor…" />
          <Select aria-label="Vendor" className="w-auto" value={filters.vendorId} onChange={(e) => set('vendorId', e.target.value)}>
            <option value="">All vendors</option>
            {vendors.data?.data.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </Select>
          <Select aria-label="Payment status" className="w-auto" value={filters.paymentStatus} onChange={(e) => set('paymentStatus', e.target.value)}>
            <option value="">All statuses</option>
            <option value="PAID">Paid</option>
            <option value="PARTIAL">Partial</option>
            <option value="UNPAID">Unpaid</option>
          </Select>
          <Select aria-label="GST" className="w-auto" value={filters.gst} onChange={(e) => set('gst', e.target.value)}>
            <option value="">GST & non-GST</option>
            <option value="GST">With GST</option>
            <option value="NON_GST">Without GST</option>
          </Select>
        </FilterBar>
        <Table>
          <THead>
            <tr>
              <Th>ID</Th>
              <Th>Date</Th>
              <Th>Vendor / Invoice</Th>
              <Th className="text-right">Taxable</Th>
              <Th className="text-right">GST</Th>
              <Th className="text-right">Total</Th>
              <Th className="text-right">Paid</Th>
              <Th className="text-right">Balance</Th>
              <Th>Status</Th>
              <Th className="w-32" />
            </tr>
          </THead>
          <TBody>
            <TableState colSpan={10} loading={isLoading} error={error} empty={data?.data.length === 0} emptyText="No purchases match these filters" />
            {data?.data.map((p) => (
              <Tr key={p.id}>
                <Td className="whitespace-nowrap font-mono text-xs text-stone-500">{p.purchaseId}</Td>
                <Td className="whitespace-nowrap">{formatDate(p.purchaseDate)}</Td>
                <Td>
                  <p className="font-medium text-stone-900">{p.vendorName}</p>
                  <p className="text-xs text-stone-500">
                    {p.invoiceNumber} · {label(p.category)}
                  </p>
                </Td>
                <Td className="num whitespace-nowrap text-right">{formatINR(p.taxableAmount)}</Td>
                <Td className="num whitespace-nowrap text-right text-stone-500">{p.gstRate > 0 ? `${p.gstRate}%` : 'No GST'}</Td>
                <Td className="num text-right font-medium">{formatINR(p.invoiceTotal)}</Td>
                <Td className="num text-right text-stone-600">{formatINR(p.amountPaid)}</Td>
                <Td className={`num text-right font-semibold ${p.balanceDue > 0 ? 'text-red-700' : 'text-stone-400'}`}>{formatINR(p.balanceDue)}</Td>
                <Td>
                  <StatusBadge status={p.paymentStatus} />
                </Td>
                <Td>
                  <div className="flex justify-end gap-1">
                    <Button variant="ghost" size="icon" aria-label={`View ${p.purchaseId}`} onClick={() => setViewId(p.id)}>
                      <Eye />
                    </Button>
                    <Button variant="ghost" size="icon" aria-label={`Edit ${p.purchaseId}`} onClick={() => openForm(p)}>
                      <Pencil />
                    </Button>
                    <Button variant="ghost" size="icon" aria-label={`Delete ${p.purchaseId}`} onClick={() => setDeleting(p)}>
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

      <PurchaseFormDialog purchase={editing} open={formOpen} onClose={() => setFormOpen(false)} />
      <PurchaseDetailDialog id={viewId} onClose={() => setViewId(null)} onPay={(p) => setPaying(p)} />
      <TransactionFormDialog open={!!paying} presetPurchase={paying} onClose={() => setPaying(null)} />
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete ${deleting?.purchaseId}?`}
        description={
          deleting && deleting.amountPaid > 0
            ? 'This purchase has payments recorded. The server will block the delete until those payments are removed.'
            : `Invoice ${deleting?.invoiceNumber} will be permanently removed.`
        }
        pending={del.isPending}
        onConfirm={() => deleting && del.mutate(deleting.id, { onSettled: () => setDeleting(null) })}
      />
    </>
  );
}
