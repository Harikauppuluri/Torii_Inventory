import { Component, Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import MainLayout from './layouts/MainLayout';
import DashboardPage from './pages/Dashboard/DashboardPage';

const BlockOverviewPage = lazy(() => import('./pages/Blocks/BlockOverviewPage'));
const CategoryPage = lazy(() => import('./pages/Blocks/CategoryPage'));
const FloorSectionPage = lazy(() => import('./pages/Blocks/FloorSectionPage'));
const LocationInventoryPage = lazy(() => import('./pages/Locations/LocationInventoryPage'));
const StaffUsagePage = lazy(() => import('./pages/StaffUsage/StaffUsagePage'));
const AvailableStockPage = lazy(() => import('./pages/AvailableStock/AvailableStockPage'));
const SearchPage = lazy(() => import('./pages/Search/SearchPage'));
const LoginPage = lazy(() => import('./pages/Login/LoginPage'));
const AdminInventoryPage = lazy(() => import('./pages/Admin/AdminInventoryPage'));
const AdminTransactionsPage = lazy(() => import('./pages/Admin/AdminTransactionsPage'));
const AdminReportsPage = lazy(() => import('./pages/Admin/AdminReportsPage'));
const AdminSettingsPage = lazy(() => import('./pages/Admin/AdminSettingsPage'));
const AdminExcelPage = lazy(() => import('./pages/Admin/AdminExcelPage'));
const EditPortalPage = lazy(() => import('./pages/Admin/EditPortalPage'));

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
          <Suspense
            fallback={
              <div className="min-h-screen bg-slate-50 flex items-center justify-center text-sm text-slate-500">
                Loading view...
              </div>
            }
          >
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
          </Suspense>
        </BrowserRouter>
      </AuthProvider>
    </ToastProvider>
    </AppErrorBoundary>
  );
}
