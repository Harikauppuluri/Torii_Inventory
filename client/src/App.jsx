import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import MainLayout from './layouts/MainLayout';
import DashboardPage from './pages/Dashboard/DashboardPage';
import BlockOverviewPage from './pages/Blocks/BlockOverviewPage';
import CategoryPage from './pages/Blocks/CategoryPage';
import LocationInventoryPage from './pages/Locations/LocationInventoryPage';
import StaffUsagePage from './pages/StaffUsage/StaffUsagePage';
import AvailableStockPage from './pages/AvailableStock/AvailableStockPage';
import SearchPage from './pages/Search/SearchPage';
import LoginPage from './pages/Login/LoginPage';
import AdminInventoryPage from './pages/Admin/AdminInventoryPage';
import AdminTransactionsPage from './pages/Admin/AdminTransactionsPage';
import AdminReportsPage from './pages/Admin/AdminReportsPage';
import AdminSettingsPage from './pages/Admin/AdminSettingsPage';

function ProtectedAdminRoute({ children }) {
  const { isAuthenticated, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-slate-500">
        Verifying administrator session...
      </div>
    );
  }
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }
  return children;
}

function LayoutRoute({ children }) {
  return <MainLayout>{children}</MainLayout>;
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<LoginPage />} />

            <Route
              path="/"
              element={
                <LayoutRoute>
                  <DashboardPage />
                </LayoutRoute>
              }
            />
            <Route
              path="/blocks/:blockId"
              element={
                <LayoutRoute>
                  <BlockOverviewPage />
                </LayoutRoute>
              }
            />
            <Route
              path="/blocks/:blockId/category/:categorySlug"
              element={
                <LayoutRoute>
                  <CategoryPage />
                </LayoutRoute>
              }
            />
            <Route
              path="/blocks/:blockId/category/:categorySlug/:itemSlug"
              element={
                <LayoutRoute>
                  <CategoryPage />
                </LayoutRoute>
              }
            />
            <Route
              path="/locations/:locationId"
              element={
                <LayoutRoute>
                  <LocationInventoryPage />
                </LayoutRoute>
              }
            />
            <Route
              path="/staff-usage"
              element={
                <LayoutRoute>
                  <StaffUsagePage />
                </LayoutRoute>
              }
            />
            <Route
              path="/available-stock"
              element={
                <LayoutRoute>
                  <AvailableStockPage />
                </LayoutRoute>
              }
            />
            <Route
              path="/search"
              element={
                <LayoutRoute>
                  <SearchPage />
                </LayoutRoute>
              }
            />

            <Route
              path="/admin/inventory"
              element={
                <ProtectedAdminRoute>
                  <LayoutRoute>
                    <AdminInventoryPage />
                  </LayoutRoute>
                </ProtectedAdminRoute>
              }
            />
            <Route
              path="/admin/transactions"
              element={
                <ProtectedAdminRoute>
                  <LayoutRoute>
                    <AdminTransactionsPage />
                  </LayoutRoute>
                </ProtectedAdminRoute>
              }
            />
            <Route
              path="/admin/reports"
              element={
                <ProtectedAdminRoute>
                  <LayoutRoute>
                    <AdminReportsPage />
                  </LayoutRoute>
                </ProtectedAdminRoute>
              }
            />
            <Route
              path="/admin/settings"
              element={
                <ProtectedAdminRoute>
                  <LayoutRoute>
                    <AdminSettingsPage />
                  </LayoutRoute>
                </ProtectedAdminRoute>
              }
            />

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ToastProvider>
  );
}
