/**
 * Live preview of the server's calculation (same integer-paise maths as
 * server/src/utils/money.ts). The server recomputes everything on save -
 * this is only for showing the user what will be stored.
 */
const toPaise = (n: number) => Math.round(n * 100);
const toRupees = (p: number) => Math.round(p) / 100;

export function gstPreview(base: number, rate: number) {
  if (!Number.isFinite(base) || base <= 0) return { gst: 0, total: 0 };
  const b = toPaise(base);
  const g = Math.round((b * Math.round(rate * 100)) / 10_000);
  return { gst: toRupees(g), total: toRupees(b + g) };
}

export function statusPreview(total: number, paid: number) {
  const t = toPaise(total);
  const p = toPaise(paid || 0);
  if (p <= 0) return 'UNPAID' as const;
  if (p >= t) return 'PAID' as const;
  return 'PARTIAL' as const;
}
