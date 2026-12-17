import { Component } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import MainLayout from './layouts/MainLayout';
import DashboardPage from './pages/Dashboard/DashboardPage';
import BlockOverviewPage from './pages/Blocks/BlockOverviewPage';
import CategoryPage from './pages/Blocks/CategoryPage';
import FloorSectionPage from './pages/Blocks/FloorSectionPage';
import LocationInventoryPage from './pages/Locations/LocationInventoryPage';
import StaffUsagePage from './pages/StaffUsage/StaffUsagePage';
import AvailableStockPage from './pages/AvailableStock/AvailableStockPage';
import SearchPage from './pages/Search/SearchPage';
import LoginPage from './pages/Login/LoginPage';
import AdminInventoryPage from './pages/Admin/AdminInventoryPage';
import AdminTransactionsPage from './pages/Admin/AdminTransactionsPage';
import AdminReportsPage from './pages/Admin/AdminReportsPage';
import AdminSettingsPage from './pages/Admin/AdminSettingsPage';
import AdminExcelPage from './pages/Admin/AdminExcelPage';
import EditPortalPage from './pages/Admin/EditPortalPage';

function ProtectedAdminRoute({ children }) {
  const { isAuthenticated, loading } = useAuth();
  const location = useLocation();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-slate-500">
        Verifying administrator session...
      </div>
    );
  }
  if (!isAuthenticated) {
    const rawTarget = location.pathname + location.search;
    const resolvedTarget =
      location.pathname === '/adminn' || location.pathname === '/admin'
        ? '/admin/inventory'
        : rawTarget;
    const target = encodeURIComponent(resolvedTarget);
    return <Navigate to={`/login?redirect=${target}`} replace />;
  }
  return children;
}

function LayoutRoute({ children }) {
  return <MainLayout>{children}</MainLayout>;
}

class AppErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error) {
    return { error };
  }
  render() {
    if (this.state.error) {
      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white border border-rose-200 rounded-xl p-6 shadow-sm space-y-2">
            <h2 className="text-lg font-bold text-rose-700">Unable to render page</h2>
            <p className="text-sm text-slate-600">{this.state.error.message}</p>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  return (
    <AppErrorBoundary>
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
              path="/blocks/:blockId/section/:sectionSlug"
              element={
                <LayoutRoute>
                  <FloorSectionPage />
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
              path="/admin"
              element={
                <ProtectedAdminRoute>
                  <Navigate to="/admin/inventory" replace />
                </ProtectedAdminRoute>
              }
            />
            <Route
              path="/adminn"
              element={
                <ProtectedAdminRoute>
                  <Navigate to="/admin/inventory" replace />
                </ProtectedAdminRoute>
              }
            />
            <Route
              path="/admin/excel"
              element={
                <ProtectedAdminRoute>
                  <LayoutRoute>
                    <AdminExcelPage />
                  </LayoutRoute>
                </ProtectedAdminRoute>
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
            <Route
              path="/admin/edit/:allocationId"
              element={
                <ProtectedAdminRoute>
                  <LayoutRoute>
                    <EditPortalPage mode="item" />
                  </LayoutRoute>
                </ProtectedAdminRoute>
              }
            />
            <Route
              path="/admin/edit-section"
              element={
                <ProtectedAdminRoute>
                  <LayoutRoute>
                    <EditPortalPage mode="section" />
                  </LayoutRoute>
                </ProtectedAdminRoute>
              }
            />

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ToastProvider>
    </AppErrorBoundary>
  );
}
