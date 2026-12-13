import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import { toast } from 'sonner';
import { ApiError } from './api';

/** Put server-side validation messages on the matching form fields. */
export function applyServerErrors<T extends FieldValues>(
  err: unknown,
  setError: UseFormSetError<T>,
  fieldMap: Record<string, string> = {},
) {
  if (!(err instanceof ApiError) || !err.details) return;
  let unmatched = false;
  for (const [field, messages] of Object.entries(err.details)) {
    const target = fieldMap[field] ?? field;
    if (target === '_') unmatched = true;
    else setError(target as Path<T>, { type: 'server', message: messages[0] });
  }
  toast.error(unmatched ? err.message : err.message || 'Please fix the highlighted fields');
}
