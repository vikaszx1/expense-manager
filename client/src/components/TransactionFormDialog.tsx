import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import type { z } from 'zod';
import { Button } from './ui/button';
import { Field } from './ui/field';
import { Input, Select, Textarea } from './ui/input';
import { Dialog, DialogFooter } from './ui/dialog';
import { AmountSummary } from './AmountSummary';
import { useList, useSave } from '@/hooks/useResource';
import { useMeta } from '@/hooks/useMeta';
import { applyServerErrors } from '@/lib/forms';
import { formatINR, label, todayISO } from '@/lib/format';
import { statusPreview } from '@/lib/gst';
import { transactionFormSchema, type TransactionForm } from '@/lib/schemas';
import type { Purchase, Transaction } from '@/lib/types';

type Out = z.output<typeof transactionFormSchema>;

const TYPE_HINTS: Record<string, string> = {
  INCOME: 'Money received, e.g. a client payment.',
  PURCHASE_PAYMENT: 'Updates the linked purchase’s amount paid, balance and status.',
  INTERNAL_TRANSFER: 'Money moved between your own accounts. Not counted as an expense.',
  ADVANCE: 'Recoverable advance (e.g. to an employee). Not counted as an expense.',
};

export function TransactionFormDialog({
  open,
  onClose,
  transaction,
  presetPurchase,
}: {
  open: boolean;
  onClose: () => void;
  transaction?: Transaction | null;
  /** Opened from a purchase: payment is locked to that purchase. */
  presetPurchase?: Purchase | null;
}) {
  const save = useSave<unknown>('transactions');
  const meta = useMeta();
  const purchases = useList<Purchase>('purchases', { pageSize: 100 });

  const {
    register,
    handleSubmit,
    watch,
    setError,
    formState: { errors },
  } = useForm<TransactionForm, unknown, Out>({
    resolver: zodResolver(transactionFormSchema),
    values: {
      date: transaction?.date ?? todayISO(),
      type: (transaction?.type as TransactionForm['type']) ?? (presetPurchase ? 'PURCHASE_PAYMENT' : ('' as TransactionForm['type'])),
      description:
        transaction?.description ?? (presetPurchase ? `Payment for invoice ${presetPurchase.invoiceNumber}` : ''),
      purchaseId: transaction?.purchaseId ?? presetPurchase?.id ?? 0,
      paymentMode: transaction?.paymentMode ?? ('' as TransactionForm['paymentMode']),
      amount: transaction?.amount ?? (presetPurchase ? presetPurchase.balanceDue : ''),
      remarks: transaction?.remarks ?? '',
    },
  });

  const type = watch('type');
  const purchaseId = Number(watch('purchaseId'));
  const amount = Number(watch('amount')) || 0;

  // Payable purchases, plus the one already linked when editing.
  const options = useMemo(
    () => (purchases.data?.data ?? []).filter((p) => p.balanceDue > 0 || p.id === transaction?.purchaseId || p.id === presetPurchase?.id),
    [purchases.data, transaction, presetPurchase],
  );
  const selected = options.find((p) => p.id === purchaseId) ?? (presetPurchase?.id === purchaseId ? presetPurchase : undefined);
  // When editing, this payment's old amount is already inside amountPaid.
  const alreadyCounted = transaction?.purchaseId === purchaseId ? (transaction?.amount ?? 0) : 0;
  const maxPayable = selected ? Math.round((selected.balanceDue + alreadyCounted) * 100) / 100 : 0;

  const onSubmit = (data: Out) =>
    save.mutate(
      {
        id: transaction?.id,
        body: {
          ...data,
          purchaseId: data.type === 'PURCHASE_PAYMENT' ? data.purchaseId : null,
          remarks: data.remarks || null,
        },
      },
      { onSuccess: onClose, onError: (e) => applyServerErrors(e, setError) },
    );

  const title = transaction ? `Edit ${transaction.transactionId}` : presetPurchase ? `Record payment · ${presetPurchase.invoiceNumber}` : 'Add transaction';

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()} title={title}>
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Date" htmlFor="t-date" required error={errors.date?.message}>
            <Input id="t-date" type="date" max={todayISO()} aria-invalid={!!errors.date} {...register('date')} />
          </Field>
          {presetPurchase ? (
            <div className="space-y-1.5">
              <p className="text-sm font-medium text-stone-700">Type</p>
              <p className="flex h-9 items-center text-sm">Purchase payment</p>
            </div>
          ) : (
          <Field label="Type" htmlFor="t-type" required error={errors.type?.message}>
            <Select id="t-type" aria-invalid={!!errors.type} {...register('type')}>
              <option value="">Select…</option>
              {meta.manualTransactionTypes.map((t) => (
                <option key={t} value={t}>
                  {label(t)}
                </option>
              ))}
            </Select>
          </Field>
          )}
        </div>
        {type && <p className="-mt-2 text-xs text-stone-500">{TYPE_HINTS[type]}</p>}

        {type === 'PURCHASE_PAYMENT' && !presetPurchase && (
          <Field label="Purchase" htmlFor="t-purchase" required error={errors.purchaseId?.message}>
            <Select id="t-purchase" aria-invalid={!!errors.purchaseId} {...register('purchaseId')}>
              <option value={0}>Select a purchase with balance due…</option>
              {options.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.purchaseId} · {p.invoiceNumber} · {p.vendorName} · due {formatINR(p.balanceDue)}
                </option>
              ))}
            </Select>
          </Field>
        )}

        <Field label="Description" htmlFor="t-description" required error={errors.description?.message}>
          <Input id="t-description" aria-invalid={!!errors.description} {...register('description')} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Amount"
            htmlFor="t-amount"
            required
            error={errors.amount?.message}
            hint={selected && type === 'PURCHASE_PAYMENT' ? `Max ${formatINR(maxPayable)}` : undefined}
          >
            <Input id="t-amount" type="number" step="0.01" min="0" inputMode="decimal" aria-invalid={!!errors.amount} {...register('amount')} />
          </Field>
          <Field label="Payment mode" htmlFor="t-mode" required error={errors.paymentMode?.message}>
            <Select id="t-mode" aria-invalid={!!errors.paymentMode} {...register('paymentMode')}>
              <option value="">Select…</option>
              {meta.paymentModes.map((m) => (
                <option key={m} value={m}>
                  {label(m)}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label="Remarks" htmlFor="t-remarks" hint="Optional" error={errors.remarks?.message}>
          <Textarea id="t-remarks" {...register('remarks')} />
        </Field>

        {type === 'PURCHASE_PAYMENT' && selected && (
          <>
            <AmountSummary
              rows={[
                { label: 'Invoice total', value: selected.invoiceTotal },
                { label: 'Paid before this payment', value: selected.amountPaid - alreadyCounted },
                { label: 'This payment', value: amount },
                { label: 'Balance after payment', value: Math.max(0, maxPayable - amount), strong: true },
              ]}
            />
            {amount > maxPayable ? (
              <p className="text-xs font-medium text-red-600">Amount is more than the balance due - the server will reject it.</p>
            ) : (
              <p className="text-xs text-stone-500">
                Status after saving: <strong>{label(statusPreview(selected.invoiceTotal, selected.amountPaid - alreadyCounted + amount))}</strong>
              </p>
            )}
          </>
        )}

        <DialogFooter>
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={save.isPending}>
            {save.isPending ? 'Saving…' : transaction ? 'Save changes' : 'Save'}
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}
