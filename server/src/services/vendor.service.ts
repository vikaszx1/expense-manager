import type { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { AppError, conflict, notFound } from '../utils/errors.js';
import type { VendorInput } from '../validators/vendor.js';
import { paginate, serializeVendor } from './serializers.js';

interface VendorListParams {
  page: number;
  pageSize: number;
  search?: string;
}

export async function listVendors({ page, pageSize, search }: VendorListParams) {
  const where: Prisma.VendorWhereInput = search
    ? {
        OR: [
          { name: { contains: search, mode: 'insensitive' } },
          { gstin: { contains: search, mode: 'insensitive' } },
          { contactNumber: { contains: search } },
        ],
      }
    : {};
  const [rows, total] = await prisma.$transaction([
    prisma.vendor.findMany({
      where,
      include: { _count: { select: { purchases: true } } },
      orderBy: { name: 'asc' },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.vendor.count({ where }),
  ]);
  return paginate(rows.map(serializeVendor), total, page, pageSize);
}

export async function getVendor(id: number) {
  const vendor = await prisma.vendor.findUnique({
    where: { id },
    include: { _count: { select: { purchases: true } } },
  });
  if (!vendor) throw notFound('Vendor');
  return serializeVendor(vendor);
}

async function assertGstinFree(gstin: string | null, exceptId?: number) {
  if (!gstin) return;
  const clash = await prisma.vendor.findUnique({ where: { gstin }, select: { id: true, name: true } });
  if (clash && clash.id !== exceptId) {
    throw new AppError(409, `GSTIN ${gstin} is already registered to "${clash.name}"`, 'DUPLICATE', {
      gstin: ['This GSTIN already belongs to another vendor'],
    });
  }
}

export async function createVendor(input: VendorInput) {
  await assertGstinFree(input.gstin);
  const vendor = await prisma.vendor.create({ data: input });
  return serializeVendor(vendor);
}

export async function updateVendor(id: number, input: VendorInput) {
  await getVendor(id);
  await assertGstinFree(input.gstin, id);
  const vendor = await prisma.vendor.update({ where: { id }, data: input });
  return serializeVendor(vendor);
}

/** Vendors with purchases can't be deleted - that would orphan financial records. */
export async function deleteVendor(id: number) {
  const vendor = await getVendor(id);
  if (vendor.purchaseCount && vendor.purchaseCount > 0) {
    throw conflict(
      `Cannot delete "${vendor.name}": ${vendor.purchaseCount} purchase(s) are linked to this vendor. Delete or reassign them first.`,
    );
  }
  await prisma.vendor.delete({ where: { id } });
}
