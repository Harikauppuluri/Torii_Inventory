import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Menu, Search, ShieldCheck, Eye } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function TopNav({ onOpenSidebar }) {
  const [query, setQuery] = useState('');
  const navigate = useNavigate();
  const { isAuthenticated, isLoggedIn } = useAuth();

  const handleSubmit = (e) => {
    e.preventDefault();
    const trimmed = query.trim();
    navigate(trimmed ? `/search?q=${encodeURIComponent(trimmed)}` : '/search');
  };

  return (
    <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-4 sm:px-6 py-3">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 flex-1 max-w-xl">
          <button
            onClick={onOpenSidebar}
            className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
            aria-label="Open menu"
          >
            <Menu className="w-5 h-5" />
          </button>

          <form onSubmit={handleSubmit} className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search items, stock types, blocks, floors, or rooms (e.g. Projector)..."
              className="w-full pl-10 pr-20 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500 focus:bg-white transition-all"
            />
            <button
              type="submit"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 px-3 py-1 text-xs font-medium text-white bg-orange-600 rounded-md hover:bg-orange-700"
            >
              Search
            </button>
          </form>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isAuthenticated ? (
            <Link
              to="/admin/inventory"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-orange-50 text-orange-700 border border-orange-200"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Admin Mode</span>
            </Link>
          ) : isLoggedIn ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-slate-100 text-slate-700 border border-slate-200">
              <Eye className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Normal User (View-Only)</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-slate-100 text-slate-600 border border-slate-200">
              <Eye className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Public Read-Only</span>
            </span>
          )}
        </div>
      </div>
    </header>
  );
}
