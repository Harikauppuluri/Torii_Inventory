import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Users, PackageCheck, ChevronRight, ShieldCheck } from 'lucide-react';
import { publicApi } from '../../services/api';
import { useFetch } from '../../hooks/useFetch';
import { useAuth } from '../../context/AuthContext';
import DashboardCards from '../../components/DashboardCards';
import BlockCards from '../../components/BlockCards';
import { formatNumber } from '../../utils/formatters';

function DashboardSkeleton() {
  return (
    <div className="space-y-5 animate-pulse">
      <div>
        <div className="h-6 w-48 bg-slate-200 rounded" />
        <div className="h-3.5 w-72 bg-slate-100 rounded mt-2" />
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="bg-white border border-slate-200 rounded-xl p-5 h-24">
            <div className="h-3 w-24 bg-slate-100 rounded" />
            <div className="h-7 w-16 bg-slate-200 rounded mt-3" />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {[1, 2].map((i) => (
          <div key={i} className="bg-white border border-slate-200 rounded-xl p-5 h-44">
            <div className="h-5 w-36 bg-slate-200 rounded" />
            <div className="h-3 w-52 bg-slate-100 rounded mt-3" />
          </div>
        ))}
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const { isAuthenticated } = useAuth();
  const { data: dash, loading: dashLoading, error: dashError } = useFetch(
    () => publicApi.getDashboard(),
    [],
    { cacheKey: 'public:dashboard' }
  );

  useEffect(() => {
    if (dash) {
      publicApi.prefetchCore();
    }
  }, [dash]);

  if (dashLoading && !dash) {
    return <DashboardSkeleton />;
  }

  if (dashError) {
    return (
      <div className="bg-rose-50 border border-rose-200 text-rose-700 p-4 rounded-xl text-sm">
        Failed to load dashboard: {dashError}
      </div>
    );
  }

  const blocks = dash?.blocks || [];
  const staffBlock = blocks.find((b) => b.blockName === 'Staff Usage');
  const availBlock = blocks.find((b) => b.blockName === 'Available Stock');

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Inventory Overview</h1>
          <p className="text-xs text-slate-500">
            Select a block or floor to inspect categorized stock and room locations.
          </p>
        </div>
      </div>

      {isAuthenticated && (
        <div className="bg-orange-50 border border-orange-200 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-sm text-orange-950">
            <ShieldCheck className="w-5 h-5 text-orange-600 shrink-0" />
            <span>
              <strong>Admin Mode Active:</strong> Open <strong>Torii Block</strong> or{' '}
              <strong>Examination Block</strong> below to add, edit, or remove items directly on
              any floor.
            </span>
          </div>
          <Link
            to="/admin/inventory"
            className="inline-flex items-center px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-orange-600 text-white hover:bg-orange-700 shrink-0 self-start sm:self-center"
          >
            Manage All / Pictures
          </Link>
        </div>
      )}

      <DashboardCards summary={dash?.summary} />

      <BlockCards blocks={blocks} />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Link
          to="/staff-usage"
          className="group bg-white border border-slate-200 rounded-xl px-5 py-3.5 shadow-sm hover:border-orange-300 transition-all flex items-center justify-between"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center">
              <Users className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900 group-hover:text-orange-700">
                Staff Usage
              </h3>
              <p className="text-xs text-slate-500">Employee-issued hardware summary</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-base font-bold text-slate-900">
              {formatNumber(staffBlock?.totalUnits || 0)}
            </span>
            <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-orange-600" />
          </div>
        </Link>

        <Link
          to="/available-stock"
          className="group bg-white border border-slate-200 rounded-xl px-5 py-3.5 shadow-sm hover:border-orange-300 transition-all flex items-center justify-between"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <PackageCheck className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900 group-hover:text-orange-700">
                Available Stock
              </h3>
              <p className="text-xs text-slate-500">
                {formatNumber(availBlock?.totalUnits || 0)} store ·{' '}
                {formatNumber(dash?.summary?.availableInventory || 0)} total available
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-base font-bold text-emerald-700">
              {formatNumber(availBlock?.totalUnits || 0)}
            </span>
            <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-orange-600" />
          </div>
        </Link>
      </div>
    </div>
  );
}
