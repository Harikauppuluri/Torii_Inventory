import { useState, useEffect } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { Loader2, Search } from 'lucide-react';
import { publicApi } from '../../services/api';
import SearchBar from '../../components/SearchBar';
import FilterDropdown from '../../components/FilterDropdown';
import { formatNumber, getStatusBadgeClass } from '../../utils/formatters';

const QUICK_TAGS = ['Projector', 'Chairs', 'Staff Table', 'Microphone', 'Laptop', 'Printer'];

export default function SearchPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [q, setQ] = useState(searchParams.get('q') || '');
  const [stockType, setStockType] = useState(searchParams.get('stockType') || '');
  const [block, setBlock] = useState(searchParams.get('block') || '');
  const [condition, setCondition] = useState(searchParams.get('condition') || '');
  const [data, setData] = useState(null);
  const [stockTypes, setStockTypes] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setQ(searchParams.get('q') || '');
    setStockType(searchParams.get('stockType') || '');
  }, [searchParams]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    publicApi
      .searchInventory({ q, stockType, block, condition })
      .then((res) => {
        if (active) {
          setData(res);
          if (res.stockTypes?.length && stockTypes.length === 0) {
            setStockTypes(res.stockTypes);
          }
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [q, stockType, block, condition, stockTypes.length]);

  const updateFilter = (key, val) => {
    const next = new URLSearchParams(searchParams);
    if (val) next.set(key, val);
    else next.delete(key);
    setSearchParams(next, { replace: true });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Search Inventory</h1>
          <p className="text-xs text-slate-500">
            Find any item across Torii Block, Examination Block, Available Stock, or Staff Usage.
          </p>
        </div>
        <div className="text-xs font-medium text-slate-600 bg-white border border-slate-200 px-3 py-1.5 rounded-lg self-start">
          {loading
            ? 'Searching...'
            : `${data?.totalResults || 0} matches · ${formatNumber(data?.totalUnits || 0)} units`}
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-sm space-y-3">
        <div className="flex flex-col lg:flex-row gap-2.5">
          <div className="flex-1">
            <SearchBar
              value={q}
              onChange={(val) => {
                setQ(val);
                updateFilter('q', val);
              }}
              placeholder="Search item, category, block, floor, or room..."
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <FilterDropdown
              label="Block"
              value={block}
              onChange={setBlock}
              options={['Torii Block', 'Examination Block', 'Available Stock', 'Staff Usage']}
              allLabel="All Blocks"
            />
            <FilterDropdown
              label="Category"
              value={stockType}
              onChange={(val) => {
                setStockType(val);
                updateFilter('stockType', val);
              }}
              options={stockTypes}
              allLabel="All Categories"
            />
            <FilterDropdown
              label="Condition"
              value={condition}
              onChange={setCondition}
              options={['Good', 'Damaged']}
              allLabel="All"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-medium text-slate-400 mr-1">Quick find:</span>
          {QUICK_TAGS.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => {
                const next = q.toLowerCase() === tag.toLowerCase() ? '' : tag;
                setQ(next);
                updateFilter('q', next);
              }}
              className={`px-2.5 py-1 rounded-full text-xs font-medium border transition-colors ${
                q.toLowerCase() === tag.toLowerCase()
                  ? 'bg-orange-600 text-white border-orange-600'
                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:border-orange-300'
              }`}
            >
              {tag}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        {loading ? (
          <div className="py-16 flex items-center justify-center gap-2 text-slate-500 text-sm">
            <Loader2 className="w-5 h-5 animate-spin text-orange-600" />
            <span>Searching inventory...</span>
          </div>
        ) : (data?.results || []).length === 0 ? (
          <div className="py-16 text-center text-slate-500">
            <Search className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            <p className="text-sm font-medium">No matching records found.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-2.5 px-4">Item</th>
                  <th className="py-2.5 px-4">Category</th>
                  <th className="py-2.5 px-4">Block & Floor</th>
                  <th className="py-2.5 px-4">Room / Location</th>
                  <th className="py-2.5 px-4 text-right">Qty</th>
                  <th className="py-2.5 px-4">Condition</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.results.map((r) => (
                  <tr key={r.allocationId} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4">
                      <div className="flex items-center gap-2.5">
                        {r.imageUrl && (
                          <img
                            src={r.imageUrl}
                            alt={r.displayName || r.item}
                            className="w-9 h-9 rounded-md border border-slate-200 object-cover shrink-0"
                          />
                        )}
                        <div>
                          <div className="font-medium text-slate-900">
                            {r.displayName || r.item}
                          </div>
                          {r.specification && (
                            <div className="text-xs text-slate-500 max-w-xs truncate">
                              {r.specification}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="py-2.5 px-4 text-xs font-medium text-slate-600">
                      {r.displayType || r.stockType}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-600">
                      <span className="font-medium text-slate-800">{r.block}</span> · {r.floor}
                    </td>
                    <td className="py-2.5 px-4 text-sm">
                      {r.block === 'Staff Usage' ? (
                        <Link to="/staff-usage" className="text-orange-600 hover:underline font-medium">
                          {r.location}
                        </Link>
                      ) : r.block === 'Available Stock' ? (
                        <Link to="/available-stock" className="text-orange-600 hover:underline font-medium">
                          {r.location}
                        </Link>
                      ) : (
                        <Link
                          to={`/locations/${r.locationId}`}
                          className="text-orange-600 hover:underline font-medium"
                        >
                          {r.location}
                        </Link>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <span className="inline-flex items-center justify-center min-w-[2.25rem] px-2.5 py-0.5 rounded-md font-bold bg-slate-100 text-slate-900">
                        {formatNumber(r.quantity)}
                      </span>
                    </td>
                    <td className="py-2.5 px-4">
                      <span
                        className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium border ${getStatusBadgeClass(
                          r.status,
                          r.condition
                        )}`}
                      >
                        {r.condition || r.status}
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
  );
}
