/** Display IDs derived from the numeric primary key, e.g. 7 -> "EXP-0007". */
export const ID_PREFIX = { vendor: 'VEN', expense: 'EXP', purchase: 'PUR', transaction: 'TXN' } as const;

export function displayId(kind: keyof typeof ID_PREFIX, id: number): string {
  return `${ID_PREFIX[kind]}-${String(id).padStart(4, '0')}`;
}

/** 'YYYY-MM-DD' -> Date at UTC midnight (matches Postgres DATE, no timezone drift). */
export function parseDate(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

/** Date -> 'YYYY-MM-DD'. */
export function formatDate(value: Date): string {
  return value.toISOString().slice(0, 10);
}

/** Prisma.Decimal | null -> number | null */
export function num(value: { toString(): string } | null | undefined): number {
  return value == null ? 0 : Number(value.toString());
}
