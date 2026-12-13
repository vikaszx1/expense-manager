import { Search, X } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { Input } from './ui/input';
import { Button } from './ui/button';

/** Debounced search box. */
export function SearchInput({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  const [local, setLocal] = useState(value);
  useEffect(() => setLocal(value), [value]);
  useEffect(() => {
    const t = setTimeout(() => local !== value && onChange(local), 300);
    return () => clearTimeout(t);
  }, [local, value, onChange]);
  return (
    <div className="relative min-w-56 flex-1 sm:max-w-xs">
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-stone-400" />
      <Input aria-label="Search" className="pl-9" placeholder={placeholder} value={local} onChange={(e) => setLocal(e.target.value)} />
    </div>
  );
}

export function FilterBar({ children, onReset, active }: { children: ReactNode; onReset: () => void; active: boolean }) {
  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-stone-100 px-4 py-3">
      {children}
      {active && (
        <Button variant="ghost" size="sm" onClick={onReset}>
          <X /> Clear
        </Button>
      )}
    </div>
  );
}

/** Generic filter state with page reset on change. */
export function useFilters<T extends Record<string, string>>(initial: T) {
  const [filters, setFilters] = useState<T>(initial);
  const [page, setPage] = useState(1);
  const set = (key: keyof T, value: string) => {
    setFilters((f) => ({ ...f, [key]: value }));
    setPage(1);
  };
  const reset = () => {
    setFilters(initial);
    setPage(1);
  };
  const active = Object.entries(filters).some(([k, v]) => v !== initial[k]);
  return { filters, set, reset, active, page, setPage };
}
