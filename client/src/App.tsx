import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AppLayout } from './components/layout/AppLayout';
import { DashboardPage } from './pages/DashboardPage';
import { ExpensesPage } from './pages/ExpensesPage';
import { PurchasesPage } from './pages/PurchasesPage';
import { VendorsPage } from './pages/VendorsPage';
import { TransactionsPage } from './pages/TransactionsPage';

function NotFound() {
  return <p className="py-20 text-center text-stone-500">Page not found.</p>;
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppLayout />}>
          <Route index element={<DashboardPage />} />
          <Route path="expenses" element={<ExpensesPage />} />
          <Route path="purchases" element={<PurchasesPage />} />
          <Route path="vendors" element={<VendorsPage />} />
          <Route path="transactions" element={<TransactionsPage />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
