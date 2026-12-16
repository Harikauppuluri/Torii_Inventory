import { NavLink, Link } from 'react-router-dom';
import {
  LayoutDashboard,
  Building2,
  School,
  Users,
  PackageCheck,
  Search,
  Settings,
  ClipboardList,
  BarChart3,
  FileSpreadsheet,
  SlidersHorizontal,
  LogIn,
  LogOut,
  X,
  Boxes,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const publicLinks = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/blocks/torii-block', label: 'Torii Block', icon: Building2 },
  { to: '/blocks/examination-block', label: 'Examination Block', icon: School },
  { to: '/staff-usage', label: 'Staff Usage', icon: Users },
  { to: '/available-stock', label: 'Available Stock', icon: PackageCheck },
  { to: '/search', label: 'Search Inventory', icon: Search },
];

const adminLinks = [
  { to: '/admin/excel', label: 'Excel', icon: FileSpreadsheet },
  { to: '/admin/inventory', label: 'Manage Inventory', icon: SlidersHorizontal },
  { to: '/admin/transactions', label: 'Stock Transactions', icon: ClipboardList },
  { to: '/admin/reports', label: 'Reports & Audit', icon: BarChart3 },
  { to: '/admin/settings', label: 'Users & Settings', icon: Settings },
];

export default function Sidebar({ open, onClose }) {
  const { isAuthenticated, isLoggedIn, admin, logout } = useAuth();

  const linkClass = ({ isActive }) =>
    `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
      isActive
        ? 'bg-orange-50 text-orange-700 border border-orange-100'
        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
    }`;

  const content = (
    <div className="flex flex-col h-full bg-white border-r border-slate-200 w-64">
      <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
        <Link to="/" className="flex items-center gap-2.5" onClick={onClose}>
          <div className="w-9 h-9 rounded-lg bg-orange-600 text-white flex items-center justify-center">
            <Boxes className="w-5 h-5" />
          </div>
          <div>
            <div className="font-semibold text-slate-900 leading-tight">Torii Inventory</div>
            <div className="text-xs text-slate-500">Asset Management</div>
          </div>
        </Link>
        <button
          onClick={onClose}
          className="lg:hidden p-1.5 rounded-md text-slate-500 hover:bg-slate-100"
          aria-label="Close navigation"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        <div>
          <p className="px-3 mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
            Inventory View
          </p>
          <nav className="space-y-1">
            {publicLinks.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={linkClass}
                  onClick={onClose}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </nav>
        </div>

        {isAuthenticated && (
          <div>
            <p className="px-3 mb-2 text-xs font-semibold uppercase tracking-wider text-orange-500">
              Administration
            </p>
            <nav className="space-y-1">
              {adminLinks.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink key={item.to} to={item.to} className={linkClass} onClick={onClose}>
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </nav>
          </div>
        )}
      </div>

      <div className="p-3 border-t border-slate-200 bg-slate-50/70">
        {isLoggedIn ? (
          <div className="space-y-2">
            <div className="px-2">
              <div className="flex items-center justify-between gap-1">
                <span className="text-xs font-medium text-slate-900 truncate">{admin?.name}</span>
                <span
                  className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                    isAuthenticated
                      ? 'bg-orange-100 text-orange-700'
                      : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {isAuthenticated ? 'Admin' : 'Normal User'}
                </span>
              </div>
              <div className="text-xs text-slate-500 truncate">{admin?.email}</div>
            </div>
            <button
              onClick={() => {
                logout();
                onClose?.();
              }}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 text-sm font-medium text-rose-600 bg-white border border-rose-200 rounded-lg hover:bg-rose-50 transition-colors"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out</span>
            </button>
          </div>
        ) : (
          <Link
            to="/login"
            onClick={onClose}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 text-sm font-medium text-orange-700 bg-orange-50 border border-orange-200 rounded-lg hover:bg-orange-100 transition-colors"
          >
            <LogIn className="w-4 h-4" />
            <span>Sign In</span>
          </Link>
        )}
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block shrink-0">{content}</aside>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-900/40" onClick={onClose} />
          <div className="relative z-10 h-full">{content}</div>
        </div>
      )}
    </>
  );
}
