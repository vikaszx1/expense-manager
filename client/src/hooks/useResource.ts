import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api, ApiError, qs } from '@/lib/api';
import type { Paginated } from '@/lib/types';

type Params = Record<string, string | number | undefined>;

/** Paginated list for a resource, e.g. useList<Expense>('expenses', { page: 1 }) */
export function useList<T>(resource: string, params: Params = {}) {
  return useQuery({
    queryKey: [resource, 'list', params],
    queryFn: () => api.get<Paginated<T>>(`/${resource}${qs(params)}`),
    placeholderData: keepPreviousData,
  });
}

export function useItem<T>(resource: string, id: number | null) {
  return useQuery({
    queryKey: [resource, 'item', id],
    queryFn: () => api.get<{ data: T }>(`/${resource}/${id}`).then((r) => r.data),
    enabled: id !== null,
  });
}

/**
 * Create / update / delete with success + error toasts.
 * Every write invalidates ALL cached data, because one change can affect
 * several screens (a payment changes the purchase, transactions and dashboard).
 */
export function useSave<TBody>(resource: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id?: number; body: TBody }) =>
      id
        ? api.put<{ message: string }>(`/${resource}/${id}`, body)
        : api.post<{ message: string }>(`/${resource}`, body),
    onSuccess: (res) => {
      toast.success(res.message);
      qc.invalidateQueries();
    },
    // Field errors are shown inline by the form; others as a toast.
    onError: (err) => {
      if (!(err instanceof ApiError && err.details)) toast.error(err.message);
    },
  });
}

export function useDelete(resource: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => api.delete<{ message: string }>(`/${resource}/${id}`),
    onSuccess: (res) => {
      toast.success(res.message);
      qc.invalidateQueries();
    },
    onError: (err) => toast.error(err.message),
  });
}
