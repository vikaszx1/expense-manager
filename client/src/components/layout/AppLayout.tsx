import { NavLink, Outlet } from 'react-router-dom';
import { ArrowLeftRight, LayoutDashboard, Menu, Receipt, ShoppingCart, Store, X } from 'lucide-react';
import { useState } from 'react';
import { cn } from '@/lib/utils';

const NAV = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/expenses', label: 'Expenses', icon: Receipt },
  { to: '/purchases', label: 'Purchases', icon: ShoppingCart },
  { to: '/vendors', label: 'Vendors', icon: Store },
  { to: '/transactions', label: 'Transactions', icon: ArrowLeftRight },
];

function Nav({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <nav className="space-y-1 px-3">
      {NAV.map(({ to, label, icon: Icon, end }) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          onClick={onNavigate}
          className={({ isActive }) =>
            cn(
              'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
              isActive ? 'bg-white/10 text-white' : 'text-brand-100/70 hover:bg-white/5 hover:text-white',
            )
          }
        >
          <Icon className="size-4" />
          {label}
        </NavLink>
      ))}
    </nav>
  );
}

function Brand() {
  return (
    <div className="flex items-center gap-2.5 px-6 py-5">
      <div className="grid size-8 place-items-center rounded-lg bg-brand-500 text-base font-bold text-brand-950">₹</div>
      <div>
        <p className="text-sm font-semibold leading-tight text-white">Ledgerly</p>
        <p className="text-[11px] leading-tight text-brand-100/60">Expense & Purchase Manager</p>
      </div>
    </div>
  );
}

export function AppLayout() {
  const [open, setOpen] = useState(false);
  return (
    <div className="min-h-screen lg:pl-60">
      <aside className="fixed inset-y-0 left-0 hidden w-60 flex-col bg-brand-950 lg:flex">
        <Brand />
        <Nav />
      </aside>

      {/* mobile top bar + drawer */}
      <header className="sticky top-0 z-30 flex items-center justify-between bg-brand-950 px-4 py-2 lg:hidden">
        <Brand />
        <button className="rounded-lg p-2 text-white" aria-label="Open menu" onClick={() => setOpen(true)}>
          <Menu className="size-5" />
        </button>
      </header>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/40" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-64 bg-brand-950">
            <div className="flex items-center justify-between pr-3">
              <Brand />
              <button className="p-2 text-white" aria-label="Close menu" onClick={() => setOpen(false)}>
                <X className="size-5" />
              </button>
            </div>
            <Nav onNavigate={() => setOpen(false)} />
          </aside>
        </div>
      )}

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        <Outlet />
      </main>
    </div>
  );
}
