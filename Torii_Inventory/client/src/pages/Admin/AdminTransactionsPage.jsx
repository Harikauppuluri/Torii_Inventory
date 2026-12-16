import { useState } from 'react';
import { Loader2, ClipboardList } from 'lucide-react';
import { adminApi } from '../../services/api';
import { useFetch } from '../../hooks/useFetch';
import SearchBar from '../../components/SearchBar';
import FilterDropdown from '../../components/FilterDropdown';
import { formatDateTime } from '../../utils/formatters';

const TX_BADGE = {
  STOCK_IN: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  STOCK_OUT: 'bg-amber-50 text-amber-700 border-amber-200',
  TRANSFER: 'bg-orange-50 text-orange-700 border-orange-200',
  ISSUE: 'bg-orange-50 text-orange-700 border-orange-200',
  RETURN: 'bg-teal-50 text-teal-700 border-teal-200',
  DAMAGE: 'bg-rose-50 text-rose-700 border-rose-200',
  CORRECTION: 'bg-slate-100 text-slate-700 border-slate-200',
};

export default function AdminTransactionsPage() {
  const [txType, setTxType] = useState('');
  const [search, setSearch] = useState('');

  const { data, loading } = useFetch(
    () => adminApi.getTransactions({ transactionType: txType || undefined, limit: 200 }),
    [txType]
  );

  const rows = (data?.transactions || []).filter((t) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return [
      t.transactionType,
      t.reason,
      t.performedBy,
      t.inventoryItemId?.stockName,
      t.inventoryItemId?.stockType,
      t.sourceLocation?.roomName,
      t.destinationLocation?.roomName,
    ]
      .join(' ')
      .toLowerCase()
      .includes(q);
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Stock Transactions</h1>
        <p className="text-sm text-slate-500">
          Complete immutable audit trail of all additions, reductions, transfers, issues, returns,
          and damage events.
        </p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex flex-col sm:flex-row gap-3 justify-between">
        <div className="flex-1 max-w-md">
          <SearchBar
            value={search}
            onChange={setSearch}
            placeholder="Search by item, reason, admin email, or room..."
          />
        </div>
        <FilterDropdown
          label="Type"
          value={txType}
          onChange={setTxType}
          options={['STOCK_IN', 'STOCK_OUT', 'TRANSFER', 'ISSUE', 'RETURN', 'DAMAGE', 'CORRECTION']}
          allLabel="All Transaction Types"
        />
      </div>

      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        {loading ? (
          <div className="py-16 flex items-center justify-center gap-2 text-slate-500">
            <Loader2 className="w-5 h-5 animate-spin text-orange-600" />
            <span>Loading audit history...</span>
          </div>
        ) : rows.length === 0 ? (
          <div className="py-16 text-center text-slate-500">
            <ClipboardList className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            <p className="text-sm">No transactions match your filters.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">Date & Time</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Item</th>
                  <th className="py-3 px-4">From → To</th>
                  <th className="py-3 px-4 text-right">Prev → New (Δ)</th>
                  <th className="py-3 px-4">Reason</th>
                  <th className="py-3 px-4">Admin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((t) => (
                  <tr key={t._id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                      {formatDateTime(t.createdAt)}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                          TX_BADGE[t.transactionType] || TX_BADGE.CORRECTION
                        }`}
                      >
                        {t.transactionType}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">
                        {t.inventoryItemId?.stockName || '—'}
                      </div>
                      <div className="text-xs text-slate-500">{t.inventoryItemId?.stockType}</div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">
                      {t.sourceLocation?.roomName || '—'} → {t.destinationLocation?.roomName || '—'}
                    </td>
                    <td className="py-3 px-4 text-right text-xs font-mono whitespace-nowrap">
                      {t.previousQuantity} → <strong>{t.newQuantity}</strong>{' '}
                      <span
                        className={
                          t.changeQuantity > 0
                            ? 'text-emerald-600'
                            : t.changeQuantity < 0
                            ? 'text-rose-600'
                            : 'text-slate-500'
                        }
                      >
                        ({t.changeQuantity > 0 ? `+${t.changeQuantity}` : t.changeQuantity})
                      </span>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700 max-w-xs">{t.reason}</td>
                    <td className="py-3 px-4 text-xs text-slate-500">{t.performedBy}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
