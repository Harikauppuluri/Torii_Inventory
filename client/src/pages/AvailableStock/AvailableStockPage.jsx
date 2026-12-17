import { Loader2, PackageCheck, Info, Image as ImageIcon } from 'lucide-react';
import { publicApi } from '../../services/api';
import { useFetch } from '../../hooks/useFetch';
import InlineImageButton from '../../components/InlineImageButton';
import { formatNumber, getStatusBadgeClass } from '../../utils/formatters';

export default function AvailableStockPage() {
  const { data, loading, error, reload } = useFetch(() => publicApi.getAvailableStock(), [], {
    cacheKey: 'public:available-stock',
  });

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24 text-slate-500 gap-2">
        <Loader2 className="w-5 h-5 animate-spin text-orange-600" />
        <span>Loading available stock...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-rose-50 border border-rose-200 text-rose-700 p-4 rounded-xl text-sm">
        {error}
      </div>
    );
  }

  const dedicatedItems = data?.dedicatedItems || [];
  const floorTagged = data?.floorTaggedAvailable || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Available Stock</h1>
          <p className="text-sm text-slate-500">
            Unassigned inventory maintained separately from floor-wise issued stock.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <div className="px-4 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-sm font-semibold text-emerald-800">
            Dedicated Store: {formatNumber(data?.dedicatedTotal || 0)} units
          </div>
          <div className="px-4 py-2 rounded-lg bg-white border border-slate-200 text-sm font-semibold text-slate-800">
            Overall Available: {formatNumber(data?.overallAvailableTotal || 0)} units
          </div>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2 bg-slate-50/50">
          <PackageCheck className="w-4 h-4 text-emerald-600" />
          <h2 className="text-base font-semibold text-slate-900">
            Dedicated Available Stock Store
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4 w-14">S.No</th>
                <th className="py-3 px-4">Stock Name</th>
                <th className="py-3 px-4">Stock Type</th>
                <th className="py-3 px-4 text-right">Available Qty</th>
                <th className="py-3 px-4">Condition</th>
                <th className="py-3 px-4">Physical Location</th>
                <th className="py-3 px-4">Specification / Remarks</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {dedicatedItems.map((item, idx) => (
                <tr key={item.allocationId} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4 text-slate-500">{idx + 1}</td>
                  <td className="py-3 px-4 font-medium text-slate-900">
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-md border border-slate-200 bg-slate-50 flex items-center justify-center overflow-hidden shrink-0">
                        {item.imageUrl ? (
                          <img
                            src={item.imageUrl}
                            alt={item.displayName || item.stockName}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <ImageIcon className="w-4 h-4 text-slate-300" />
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span>{item.displayName || item.stockName}</span>
                        <InlineImageButton
                          label={item.displayName || item.stockName}
                          hasImage={Boolean(item.imageUrl)}
                          compact
                          onSuccess={reload}
                        />
                      </div>
                    </div>
                  </td>
                  <td className="py-3 px-4 text-slate-700">
                    {item.displayType || item.stockType}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <span className="inline-flex px-2.5 py-1 rounded-md font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                      {formatNumber(item.availableQuantity)}
                    </span>
                  </td>
                  <td className="py-3 px-4">
                    <span
                      className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium border ${getStatusBadgeClass(
                        'Available',
                        item.condition
                      )}`}
                    >
                      {item.condition || 'Good'}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-slate-600 text-xs">{item.physicalLocation}</td>
                  <td className="py-3 px-4 text-slate-600 text-xs">
                    {[item.specification, item.remarks].filter(Boolean).join(' · ') || '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {floorTagged.length > 0 && (
        <div className="bg-white border border-orange-200 rounded-xl shadow-sm overflow-hidden">
          <div className="px-5 py-3.5 bg-orange-50/70 border-b border-orange-100 flex items-start gap-2.5">
            <Info className="w-4 h-4 text-orange-600 shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm font-semibold text-orange-950">
                Floor-Tagged Available Units ({formatNumber(data?.floorTaggedTotal || 0)})
              </h3>
              <p className="text-xs text-orange-800">
                Units recorded under a physical floor section whose source location field is marked
                &ldquo;Available Stock&rdquo;. Included in the overall Available Inventory total
                without double-counting.
              </p>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">Stock Name</th>
                  <th className="py-3 px-4">Stock Type</th>
                  <th className="py-3 px-4 text-right">Qty</th>
                  <th className="py-3 px-4">Physical Location</th>
                  <th className="py-3 px-4">Specification</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {floorTagged.map((item) => (
                  <tr key={item.allocationId}>
                    <td className="py-3 px-4 font-medium text-slate-900">
                      {item.displayName || item.stockName}
                    </td>
                    <td className="py-3 px-4 text-slate-700">
                      {item.displayType || item.stockType}
                    </td>
                    <td className="py-3 px-4 text-right font-bold text-emerald-700">
                      {formatNumber(item.availableQuantity)}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">{item.physicalLocation}</td>
                    <td className="py-3 px-4 text-xs text-slate-600">{item.specification || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
