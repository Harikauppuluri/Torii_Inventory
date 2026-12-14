import { useState } from 'react';
import { Shield, Users, Loader2, RotateCcw } from 'lucide-react';
import { publicApi, adminApi } from '../../services/api';
import { useFetch } from '../../hooks/useFetch';
import { useAuth } from '../../context/AuthContext';
import SearchBar from '../../components/SearchBar';
import ReturnStaffModal from '../../components/ReturnStaffModal';
import { formatNumber, getStatusBadgeClass } from '../../utils/formatters';

export default function StaffUsagePage() {
  const { isAuthenticated } = useAuth();
  const [search, setSearch] = useState('');
  const [returnTarget, setReturnTarget] = useState(null);

  const { data: summaryData, loading: sumLoading } = useFetch(
    () => publicApi.getStaffSummary(),
    []
  );

  const {
    data: adminStaffData,
    loading: adminLoading,
    reload: reloadAdminStaff,
  } = useFetch(
    () => (isAuthenticated ? adminApi.getStaffAssets() : Promise.resolve(null)),
    [isAuthenticated]
  );

  const { data: locData } = useFetch(
    () => (isAuthenticated ? adminApi.getLocations() : Promise.resolve({ locations: [] })),
    [isAuthenticated]
  );

  if (sumLoading || (isAuthenticated && adminLoading)) {
    return (
      <div className="flex items-center justify-center py-24 text-slate-500 gap-2">
        <Loader2 className="w-5 h-5 animate-spin text-indigo-600" />
        <span>Loading staff usage inventory...</span>
      </div>
    );
  }

  const adminAssets = (adminStaffData?.assets || []).filter((a) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return [
      a.employeeName,
      a.inventoryItemId?.stockType,
      a.inventoryItemId?.stockName,
      a.specification,
      a.remarks,
    ]
      .join(' ')
      .toLowerCase()
      .includes(q);
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Staff Usage</h1>
          <p className="text-sm text-slate-500">
            Assets issued to employees across Torii Block and Examination Block.
          </p>
        </div>
        <div className="flex gap-3">
          <div className="px-4 py-2 rounded-lg bg-white border border-slate-200 text-sm font-semibold text-slate-800">
            Active Staff Units:{' '}
            <span className="text-indigo-600">
              {formatNumber(summaryData?.totalQuantity || 0)}
            </span>
          </div>
          <div className="px-4 py-2 rounded-lg bg-rose-50 border border-rose-200 text-sm font-semibold text-rose-700">
            Damaged: {formatNumber(summaryData?.damagedCount || 0)}
          </div>
        </div>
      </div>

      {!isAuthenticated && (
        <div className="flex items-start gap-3 p-4 rounded-xl bg-indigo-50/70 border border-indigo-200 text-sm text-indigo-900">
          <Shield className="w-5 h-5 text-indigo-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-medium">Privacy Protection Active</p>
            <p className="text-xs text-indigo-700 mt-0.5">
              {summaryData?.privacyNotice ||
                'Employee names and private device identifiers are visible only to authenticated administrators.'}
            </p>
          </div>
        </div>
      )}

      {isAuthenticated ? (
        <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/50">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
              <Users className="w-4 h-4 text-indigo-600" />
              <span>Employee Asset Assignments (Admin View)</span>
            </div>
            <div className="w-full sm:w-72">
              <SearchBar
                value={search}
                onChange={setSearch}
                placeholder="Search employee, item, serial..."
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">Employee Name</th>
                  <th className="py-3 px-4">Item / Stock Type</th>
                  <th className="py-3 px-4 text-right">Qty</th>
                  <th className="py-3 px-4">Technical Specification</th>
                  <th className="py-3 px-4">Issued Date</th>
                  <th className="py-3 px-4">Status / Condition</th>
                  <th className="py-3 px-4">Remarks</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {adminAssets.map((sa) => (
                  <tr key={sa._id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-medium text-slate-900">{sa.employeeName}</td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-800">
                        {sa.inventoryItemId?.stockName}
                      </div>
                      <div className="text-xs text-slate-500">{sa.inventoryItemId?.stockType}</div>
                    </td>
                    <td className="py-3 px-4 text-right font-bold">{sa.quantity}</td>
                    <td className="py-3 px-4 text-xs text-slate-600 max-w-xs whitespace-pre-line">
                      {sa.specification || '—'}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">{sa.issuedDate || '—'}</td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium border ${getStatusBadgeClass(
                          sa.returnStatus,
                          sa.currentCondition
                        )}`}
                      >
                        {sa.returnStatus} ({sa.currentCondition || 'Good'})
                      </span>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 max-w-xs">
                      {sa.remarks || '—'}
                    </td>
                    <td className="py-3 px-4 text-right">
                      {sa.returnStatus !== 'Returned' && (
                        <button
                          onClick={() => setReturnTarget(sa)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-md hover:bg-indigo-100"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Return</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 bg-slate-50/50">
            <h2 className="text-base font-semibold text-slate-900">
              Aggregated Staff Asset Summary
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">Stock Type</th>
                  <th className="py-3 px-4">Item Name</th>
                  <th className="py-3 px-4 text-right">Issued Quantity</th>
                  <th className="py-3 px-4 text-right">Good Condition</th>
                  <th className="py-3 px-4 text-right">Damaged</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(summaryData?.aggregatedItems || []).map((row) => (
                  <tr key={`${row.stockType}-${row.stockName}`} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 text-slate-700">{row.stockType}</td>
                    <td className="py-3 px-4 font-medium text-slate-900">{row.stockName}</td>
                    <td className="py-3 px-4 text-right font-bold text-slate-900">
                      {formatNumber(row.totalQuantity)}
                    </td>
                    <td className="py-3 px-4 text-right text-emerald-700 font-medium">
                      {formatNumber(row.goodQuantity)}
                    </td>
                    <td className="py-3 px-4 text-right text-rose-600 font-medium">
                      {row.damagedQuantity > 0 ? formatNumber(row.damagedQuantity) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ReturnStaffModal
        staffAsset={returnTarget}
        locations={locData?.locations || []}
        onClose={() => setReturnTarget(null)}
        onSuccess={reloadAdminStaff}
      />
    </div>
  );
}
