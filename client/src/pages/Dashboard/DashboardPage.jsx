import { Link } from 'react-router-dom';
import { Users, PackageCheck, ChevronRight, Loader2, ShieldCheck } from 'lucide-react';
import { publicApi } from '../../services/api';
import { useFetch } from '../../hooks/useFetch';
import { useAuth } from '../../context/AuthContext';
import DashboardCards from '../../components/DashboardCards';
import BlockCards from '../../components/BlockCards';
import { formatNumber } from '../../utils/formatters';

export default function DashboardPage() {
  const { isAuthenticated } = useAuth();
  const { data: dash, loading: dashLoading, error: dashError } = useFetch(
    () => publicApi.getDashboard(),
    []
  );
  const { data: blocksData, loading: blocksLoading } = useFetch(
    () => publicApi.getBlocks(),
    []
  );

  if (dashLoading || blocksLoading) {
    return (
      <div className="flex items-center justify-center py-24 text-slate-500 gap-2">
        <Loader2 className="w-5 h-5 animate-spin text-indigo-600" />
        <span>Loading inventory...</span>
      </div>
    );
  }

  if (dashError) {
    return (
      <div className="bg-rose-50 border border-rose-200 text-rose-700 p-4 rounded-xl text-sm">
        Failed to load dashboard: {dashError}
      </div>
    );
  }

  const blocks = blocksData?.blocks || [];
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
        <div className="bg-indigo-50 border border-indigo-200 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-sm text-indigo-950">
            <ShieldCheck className="w-5 h-5 text-indigo-600 shrink-0" />
            <span>
              <strong>Admin Mode Active:</strong> Open <strong>Torii Block</strong> or{' '}
              <strong>Examination Block</strong> below to add, edit, or remove items directly on
              any floor.
            </span>
          </div>
          <Link
            to="/admin/inventory"
            className="inline-flex items-center px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700 shrink-0 self-start sm:self-center"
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
          className="group bg-white border border-slate-200 rounded-xl px-5 py-3.5 shadow-sm hover:border-indigo-300 transition-all flex items-center justify-between"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center">
              <Users className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900 group-hover:text-indigo-700">
                Staff Usage
              </h3>
              <p className="text-xs text-slate-500">Employee-issued hardware summary</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-base font-bold text-slate-900">
              {formatNumber(staffBlock?.totalUnits || 0)}
            </span>
            <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-indigo-600" />
          </div>
        </Link>

        <Link
          to="/available-stock"
          className="group bg-white border border-slate-200 rounded-xl px-5 py-3.5 shadow-sm hover:border-indigo-300 transition-all flex items-center justify-between"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <PackageCheck className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900 group-hover:text-indigo-700">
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
            <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-indigo-600" />
          </div>
        </Link>
      </div>
    </div>
  );
}
