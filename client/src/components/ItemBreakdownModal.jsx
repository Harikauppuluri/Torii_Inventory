import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { X, MapPin, Layers, Loader2, ExternalLink } from 'lucide-react';
import { publicApi } from '../services/api';
import { formatNumber, getStatusBadgeClass } from '../utils/formatters';

export default function ItemBreakdownModal({
  item,
  currentBlockName = '',
  currentFloorName = '',
  onClose,
}) {
  const [campusData, setCampusData] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!item) return;
    let active = true;
    setLoading(true);
    publicApi
      .getItemBreakdown({
        name: item.displayName || item.stockName,
        type: item.displayType || item.stockType,
      })
      .then((res) => {
        if (active) setCampusData(res);
      })
      .catch(() => {
        if (active) setCampusData(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [item]);

  if (!item) return null;

  const title = item.displayName || item.stockName;
  const category = item.displayType || item.stockType;
  const floorLocations = item.locations || [];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-2xl w-full overflow-hidden my-8"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-start justify-between gap-4">
          <div>
            <span className="inline-block px-2.5 py-0.5 rounded-full text-xs font-medium bg-indigo-50 text-indigo-700 border border-indigo-100">
              {category}
            </span>
            <h3 className="mt-1.5 text-xl font-bold text-slate-900">{title}</h3>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200/60"
            aria-label="Close details"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
          {/* Quick Totals */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {floorLocations.length > 0 && (
              <div className="p-3 rounded-xl bg-indigo-50/70 border border-indigo-100">
                <div className="text-xs text-indigo-700 font-medium">
                  On {currentFloorName || 'This Floor'}
                </div>
                <div className="mt-1 text-2xl font-bold text-indigo-900">
                  {formatNumber(item.totalQuantity)}
                </div>
              </div>
            )}
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-xs text-slate-500 font-medium">Campus Total</div>
              <div className="mt-1 text-2xl font-bold text-slate-900">
                {loading ? '—' : formatNumber(campusData?.totalUnits ?? item.totalQuantity)}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-100">
              <div className="text-xs text-emerald-700 font-medium">Available</div>
              <div className="mt-1 text-2xl font-bold text-emerald-800">
                {loading ? '—' : formatNumber(campusData?.availableUnits ?? 0)}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-rose-50/70 border border-rose-100">
              <div className="text-xs text-rose-700 font-medium">Damaged</div>
              <div className="mt-1 text-2xl font-bold text-rose-700">
                {loading ? '—' : formatNumber(campusData?.damagedUnits ?? 0)}
              </div>
            </div>
          </div>

          {/* Specifications */}
          {(campusData?.specifications?.length > 0 || item.specifications?.length > 0) && (
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1">
                Specifications
              </div>
              <ul className="text-xs text-slate-700 space-y-1">
                {(campusData?.specifications || item.specifications).map((spec, i) => (
                  <li key={i} className="whitespace-pre-line">
                    • {spec}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Floor Breakdown */}
          {floorLocations.length > 0 && (
            <div>
              <div className="flex items-center gap-2 mb-2.5">
                <Layers className="w-4 h-4 text-indigo-600" />
                <h4 className="text-sm font-semibold text-slate-900">
                  Where present on {currentBlockName} · {currentFloorName}
                </h4>
              </div>
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold uppercase text-slate-500">
                      <th className="py-2.5 px-4">Room / Location</th>
                      <th className="py-2.5 px-4">Section</th>
                      <th className="py-2.5 px-4 text-right">Quantity</th>
                      <th className="py-2.5 px-4">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {floorLocations.map((loc, idx) => (
                      <tr key={`${loc.locationId}-${idx}`} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-4 font-medium text-slate-900">
                          <Link
                            to={`/locations/${loc.locationId}`}
                            onClick={onClose}
                            className="inline-flex items-center gap-1 text-indigo-600 hover:underline"
                          >
                            <span>{loc.roomName}</span>
                            <ExternalLink className="w-3 h-3" />
                          </Link>
                        </td>
                        <td className="py-2.5 px-4 text-xs text-slate-600">
                          {loc.inventorySection}
                        </td>
                        <td className="py-2.5 px-4 text-right font-bold text-slate-900">
                          {formatNumber(loc.quantity)}
                        </td>
                        <td className="py-2.5 px-4">
                          <span
                            className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium border ${getStatusBadgeClass(
                              loc.status,
                              loc.condition
                            )}`}
                          >
                            {loc.condition || loc.status || 'Good'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Full Campus Breakdown */}
          <div>
            <div className="flex items-center gap-2 mb-2.5">
              <MapPin className="w-4 h-4 text-indigo-600" />
              <h4 className="text-sm font-semibold text-slate-900">
                All Locations Across Campus
              </h4>
            </div>

            {loading ? (
              <div className="py-6 flex items-center justify-center gap-2 text-xs text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
                <span>Loading campus-wide locations...</span>
              </div>
            ) : (
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold uppercase text-slate-500">
                      <th className="py-2.5 px-4">Block & Floor</th>
                      <th className="py-2.5 px-4">Room / Location</th>
                      <th className="py-2.5 px-4 text-right">Qty</th>
                      <th className="py-2.5 px-4">Condition</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(campusData?.locations || []).map((loc, idx) => (
                      <tr key={`${loc.allocationId}-${idx}`} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-4 text-xs text-slate-600">
                          <div className="font-medium text-slate-800">{loc.blockName}</div>
                          <div>{loc.floorName}</div>
                        </td>
                        <td className="py-2.5 px-4 font-medium text-slate-900">
                          {loc.locationId ? (
                            <Link
                              to={`/locations/${loc.locationId}`}
                              onClick={onClose}
                              className="text-indigo-600 hover:underline"
                            >
                              {loc.roomName}
                            </Link>
                          ) : (
                            loc.roomName
                          )}
                        </td>
                        <td className="py-2.5 px-4 text-right font-bold text-slate-900">
                          {formatNumber(loc.quantity)}
                        </td>
                        <td className="py-2.5 px-4">
                          <span
                            className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium border ${getStatusBadgeClass(
                              loc.status,
                              loc.condition
                            )}`}
                          >
                            {loc.condition || loc.status || 'Good'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
