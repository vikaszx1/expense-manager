import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import type { z } from 'zod';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { PageHeader } from '@/components/PageHeader';
import { FilterBar, SearchInput, useFilters } from '@/components/Filters';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Field } from '@/components/ui/field';
import { Input, Select, Textarea } from '@/components/ui/input';
import { ConfirmDialog, Dialog, DialogFooter } from '@/components/ui/dialog';
import { Pagination, Table, TableState, TBody, Td, Th, THead, Tr } from '@/components/ui/table';
import { useDelete, useList, useSave } from '@/hooks/useResource';
import { useMeta } from '@/hooks/useMeta';
import { applyServerErrors } from '@/lib/forms';
import { label } from '@/lib/format';
import { vendorFormSchema, type VendorForm } from '@/lib/schemas';
import type { Vendor } from '@/lib/types';

type Out = z.output<typeof vendorFormSchema>;

function VendorFormDialog({ vendor, open, onClose }: { vendor: Vendor | null; open: boolean; onClose: () => void }) {
  const save = useSave<unknown>('vendors');
  const meta = useMeta();
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    setError,
    clearErrors,
    formState: { errors },
  } = useForm<VendorForm, unknown, Out>({
    resolver: zodResolver(vendorFormSchema),
    values: {
      name: vendor?.name ?? '',
      contactNumber: vendor?.contactNumber ?? '',
      gstin: vendor?.gstin ?? '',
      registrationStatus: vendor?.registrationStatus ?? 'REGISTERED',
      address: vendor?.address ?? '',
    },
  });
  const unregistered = watch('registrationStatus') === 'UNREGISTERED';

  // Unregistered vendors have no GSTIN - clear any value typed earlier.
  useEffect(() => {
    if (unregistered) {
      setValue('gstin', '');
      clearErrors('gstin');
    }
  }, [unregistered, setValue, clearErrors]);

  const onSubmit = (data: Out) =>
    save.mutate(
      { id: vendor?.id, body: { ...data, gstin: data.gstin || null } },
      { onSuccess: onClose, onError: (e) => applyServerErrors(e, setError) },
    );

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()} title={vendor ? `Edit ${vendor.vendorId}` : 'Add vendor'}>
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <Field label="Vendor name" htmlFor="name" required error={errors.name?.message}>
          <Input id="name" aria-invalid={!!errors.name} {...register('name')} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Contact number" htmlFor="contactNumber" required error={errors.contactNumber?.message}>
            <Input id="contactNumber" inputMode="tel" aria-invalid={!!errors.contactNumber} {...register('contactNumber')} />
          </Field>
          <Field label="Registration status" htmlFor="registrationStatus" required error={errors.registrationStatus?.message}>
            <Select id="registrationStatus" {...register('registrationStatus')}>
              {meta.registrationStatuses.map((s) => (
                <option key={s} value={s}>
                  {label(s)}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field
          label="GSTIN"
          htmlFor="gstin"
          required={!unregistered}
          error={errors.gstin?.message}
          hint={unregistered ? 'Not applicable for unregistered vendors' : '15 characters, e.g. 27AAPFU0939F1ZV'}
        >
          <Input
            id="gstin"
            className="uppercase"
            maxLength={15}
            disabled={unregistered}
            aria-invalid={!!errors.gstin}
            {...register('gstin')}
          />
        </Field>
        <Field label="Address" htmlFor="address" required error={errors.address?.message}>
          <Textarea id="address" aria-invalid={!!errors.address} {...register('address')} />
        </Field>
        <DialogFooter>
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={save.isPending}>
            {save.isPending ? 'Saving…' : vendor ? 'Save changes' : 'Add vendor'}
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}

const regTone = { REGISTERED: 'green', COMPOSITION: 'blue', UNREGISTERED: 'gray' } as const;

export function VendorsPage() {
  const { filters, set, reset, active, page, setPage } = useFilters({ search: '' });
  const { data, isLoading, error } = useList<Vendor>('vendors', { ...filters, page });
  const del = useDelete('vendors');
  const [editing, setEditing] = useState<Vendor | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [deleting, setDeleting] = useState<Vendor | null>(null);

  const openForm = (v: Vendor | null) => {
    setEditing(v);
    setFormOpen(true);
  };

  return (
    <>
      <PageHeader
        title="Vendors"
        description="Suppliers you purchase from. Vendors with purchases can't be deleted."
        action={
          <Button onClick={() => openForm(null)}>
            <Plus /> Add vendor
          </Button>
        }
      />
      <Card>
        <FilterBar onReset={reset} active={active}>
          <SearchInput value={filters.search} onChange={(v) => set('search', v)} placeholder="Search name, GSTIN, phone…" />
        </FilterBar>
        <Table>
          <THead>
            <tr>
              <Th>ID</Th>
              <Th>Vendor</Th>
              <Th>Contact</Th>
              <Th>GSTIN</Th>
              <Th>Registration</Th>
              <Th className="text-right">Purchases</Th>
              <Th className="w-24" />
            </tr>
          </THead>
          <TBody>
            <TableState colSpan={7} loading={isLoading} error={error} empty={data?.data.length === 0} emptyText="No vendors yet" />
            {data?.data.map((v) => (
              <Tr key={v.id}>
                <Td className="whitespace-nowrap font-mono text-xs text-stone-500">{v.vendorId}</Td>
                <Td>
                  <p className="font-medium text-stone-900">{v.name}</p>
                  <p className="max-w-xs truncate text-xs text-stone-500">{v.address}</p>
                </Td>
                <Td className="num">{v.contactNumber}</Td>
                <Td className="font-mono text-xs">{v.gstin ?? <span className="text-stone-400">—</span>}</Td>
                <Td>
                  <Badge tone={regTone[v.registrationStatus]}>{label(v.registrationStatus)}</Badge>
                </Td>
                <Td className="num text-right">{v.purchaseCount ?? 0}</Td>
                <Td>
                  <div className="flex justify-end gap-1">
                    <Button variant="ghost" size="icon" aria-label={`Edit ${v.name}`} onClick={() => openForm(v)}>
                      <Pencil />
                    </Button>
                    <Button variant="ghost" size="icon" aria-label={`Delete ${v.name}`} onClick={() => setDeleting(v)}>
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

      <VendorFormDialog vendor={editing} open={formOpen} onClose={() => setFormOpen(false)} />
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete ${deleting?.name}?`}
        description={
          deleting?.purchaseCount
            ? `This vendor has ${deleting.purchaseCount} purchase(s), so the server will block the delete to protect your records.`
            : 'This vendor will be permanently removed.'
        }
        pending={del.isPending}
        onConfirm={() => deleting && del.mutate(deleting.id, { onSettled: () => setDeleting(null) })}
      />
    </>
  );
}
