import { useState } from 'react';
import { Lock, Pencil, Plus, Trash2 } from 'lucide-react';
import { PageHeader } from '@/components/PageHeader';
import { FilterBar, SearchInput, useFilters } from '@/components/Filters';
import { TransactionFormDialog } from '@/components/TransactionFormDialog';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { TypeBadge } from '@/components/ui/badge';
import { Input, Select } from '@/components/ui/input';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Pagination, Table, TableState, TBody, Td, Th, THead, Tr } from '@/components/ui/table';
import { useDelete, useList } from '@/hooks/useResource';
import { useMeta } from '@/hooks/useMeta';
import { formatDate, formatINR, label } from '@/lib/format';
import type { Transaction } from '@/lib/types';

export function TransactionsPage() {
  const { filters, set, reset, active, page, setPage } = useFilters({ search: '', type: '', paymentMode: '', from: '', to: '' });
  const { data, isLoading, error } = useList<Transaction>('transactions', { ...filters, page });
  const del = useDelete('transactions');
  const meta = useMeta();
  const [editing, setEditing] = useState<Transaction | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [deleting, setDeleting] = useState<Transaction | null>(null);

  const openForm = (t: Transaction | null) => {
    setEditing(t);
    setFormOpen(true);
  };

  return (
    <>
      <PageHeader
        title="Transactions"
        description="Every payment and receipt. Expense entries are added automatically from the Expenses page."
        action={
          <Button onClick={() => openForm(null)}>
            <Plus /> Add transaction
          </Button>
        }
      />
      <Card>
        <FilterBar onReset={reset} active={active}>
          <SearchInput value={filters.search} onChange={(v) => set('search', v)} placeholder="Search description or remarks…" />
          <Select aria-label="Type" className="w-auto" value={filters.type} onChange={(e) => set('type', e.target.value)}>
            <option value="">All types</option>
            {meta.transactionTypes.map((t) => (
              <option key={t} value={t}>
                {label(t)}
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
              <Th>Type</Th>
              <Th>Description</Th>
              <Th>Reference</Th>
              <Th>Mode</Th>
              <Th className="text-right">Amount</Th>
              <Th className="w-24" />
            </tr>
          </THead>
          <TBody>
            <TableState colSpan={8} loading={isLoading} error={error} empty={data?.data.length === 0} emptyText="No transactions match these filters" />
            {data?.data.map((t) => (
              <Tr key={t.id}>
                <Td className="whitespace-nowrap font-mono text-xs text-stone-500">{t.transactionId}</Td>
                <Td className="whitespace-nowrap">{formatDate(t.date)}</Td>
                <Td>
                  <TypeBadge type={t.type} />
                </Td>
                <Td>
                  <p className="font-medium text-stone-900">{t.description}</p>
                  {t.remarks && <p className="max-w-xs truncate text-xs text-stone-500">{t.remarks}</p>}
                </Td>
                <Td className="font-mono text-xs">{t.reference ?? <span className="text-stone-400">—</span>}</Td>
                <Td>{label(t.paymentMode)}</Td>
                <Td className={`num text-right font-semibold ${t.type === 'INCOME' ? 'text-emerald-700' : ''}`}>
                  {t.type === 'INCOME' ? '+' : '−'}
                  {formatINR(t.amount)}
                </Td>
                <Td>
                  {t.readOnly ? (
                    <div className="flex justify-end pr-2" title="Managed from the Expenses page">
                      <Lock className="size-4 text-stone-400" aria-label="Managed from the Expenses page" />
                    </div>
                  ) : (
                    <div className="flex justify-end gap-1">
                      <Button variant="ghost" size="icon" aria-label={`Edit ${t.transactionId}`} onClick={() => openForm(t)}>
                        <Pencil />
                      </Button>
                      <Button variant="ghost" size="icon" aria-label={`Delete ${t.transactionId}`} onClick={() => setDeleting(t)}>
                        <Trash2 className="text-red-600" />
                      </Button>
                    </div>
                  )}
                </Td>
              </Tr>
            ))}
          </TBody>
        </Table>
        {data && <Pagination page={page} totalPages={data.meta.totalPages} total={data.meta.total} onPage={setPage} />}
      </Card>

      <TransactionFormDialog open={formOpen} transaction={editing} onClose={() => setFormOpen(false)} />
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete ${deleting?.transactionId}?`}
        description={
          deleting?.type === 'PURCHASE_PAYMENT'
            ? `The linked purchase ${deleting.reference} will be recalculated (balance goes up by ${formatINR(deleting.amount)}).`
            : 'This transaction will be permanently removed.'
        }
        pending={del.isPending}
        onConfirm={() => deleting && del.mutate(deleting.id, { onSettled: () => setDeleting(null) })}
      />
    </>
  );
}
