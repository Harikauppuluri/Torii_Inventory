import { useState, useMemo } from 'react';
import { ArrowUpDown, Inbox, Image as ImageIcon } from 'lucide-react';
import SearchBar from './SearchBar';
import FilterDropdown from './FilterDropdown';
import InlineImageButton from './InlineImageButton';
import { formatNumber, getStatusBadgeClass } from '../utils/formatters';

export default function InventoryTable({
  items = [],
  stockTypes = [],
  renderActions = null,
  emptyMessage = 'No inventory records found in this location.',
  showLocationColumn = false,
  onImageUpdated = null,
}) {
  const [search, setSearch] = useState('');
  const [stockTypeFilter, setStockTypeFilter] = useState('');
  const [sortBy, setSortBy] = useState('serial');
  const [sortDir, setSortDir] = useState('asc');
  const [imageOverrides, setImageOverrides] = useState({});

  const toggleSort = (field) => {
    if (sortBy === field) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(field);
      setSortDir(field === 'quantity' ? 'desc' : 'asc');
    }
  };

  const filteredAndSorted = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = items.filter((item) => {
      const cleanType = item.displayType || item.stockType;
      const cleanName = item.displayName || item.stockName;
      if (stockTypeFilter && cleanType !== stockTypeFilter && item.stockType !== stockTypeFilter) {
        return false;
      }
      if (!q) return true;
      const text = [
        cleanName,
        item.stockName,
        cleanType,
        item.specification,
        item.condition,
        item.roomName,
        item.blockName,
      ]
        .join(' ')
        .toLowerCase();
      return text.includes(q);
    });

    if (sortBy === 'serial') return filtered;

    return [...filtered].sort((a, b) => {
      let cmp = 0;
      if (sortBy === 'stockName') {
        cmp = (a.displayName || a.stockName || '').localeCompare(b.displayName || b.stockName || '');
      } else if (sortBy === 'quantity') {
        cmp = (Number(a.quantity) || 0) - (Number(b.quantity) || 0);
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [items, search, stockTypeFilter, sortBy, sortDir]);

  const totalDisplayedUnits = filteredAndSorted.reduce((s, i) => s + (Number(i.quantity) || 0), 0);

  return (
    <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
      <div className="p-3.5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/50">
        <div className="flex-1 max-w-sm">
          <SearchBar
            value={search}
            onChange={setSearch}
            placeholder="Filter items in this view..."
          />
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <FilterDropdown
            label="Category"
            value={stockTypeFilter}
            onChange={setStockTypeFilter}
            options={stockTypes}
            allLabel="All Categories"
          />
          <div className="text-xs font-medium text-slate-600 bg-white border border-slate-200 px-3 py-2 rounded-lg">
            {filteredAndSorted.length} rows · {formatNumber(totalDisplayedUnits)} units
          </div>
        </div>
      </div>

      {filteredAndSorted.length === 0 ? (
        <div className="py-14 px-4 text-center">
          <Inbox className="w-9 h-9 text-slate-300 mx-auto mb-2.5" />
          <p className="text-sm font-medium text-slate-700">{emptyMessage}</p>
          {(search || stockTypeFilter) && (
            <button
              onClick={() => {
                setSearch('');
                setStockTypeFilter('');
              }}
              className="mt-2 text-xs font-medium text-orange-600 hover:text-orange-700"
            >
              Reset filters
            </button>
          )}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-2.5 px-4 w-12">#</th>
                <th className="py-2.5 px-4">
                  <button
                    type="button"
                    onClick={() => toggleSort('stockName')}
                    className="inline-flex items-center gap-1 hover:text-slate-800"
                  >
                    <span>Item</span>
                    <ArrowUpDown className="w-3.5 h-3.5" />
                  </button>
                </th>
                <th className="py-2.5 px-4">Category</th>
                {showLocationColumn && <th className="py-2.5 px-4">Location</th>}
                <th className="py-2.5 px-4 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('quantity')}
                    className="inline-flex items-center gap-1 hover:text-slate-800"
                  >
                    <span>Qty</span>
                    <ArrowUpDown className="w-3.5 h-3.5" />
                  </button>
                </th>
                <th className="py-2.5 px-4">Condition</th>
                {renderActions && <th className="py-2.5 px-4 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredAndSorted.map((row, index) => {
                const name = row.displayName || row.stockName;
                const type = row.displayType || row.stockType;
                const displayImg = imageOverrides[name?.toLowerCase()] || row.imageUrl;
                return (
                  <tr key={row.allocationId || index} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 text-xs text-slate-400">
                      {row.serialNumber || index + 1}
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-md border border-slate-200 bg-slate-50 flex items-center justify-center overflow-hidden shrink-0">
                          {displayImg ? (
                            <img
                              src={displayImg}
                              alt={name}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <ImageIcon className="w-4 h-4 text-slate-300" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <div className="font-medium text-slate-900">
                              {name || (
                                <span className="italic text-amber-600">Unnamed ({type})</span>
                              )}
                            </div>
                            {name && (
                              <InlineImageButton
                                label={name}
                                hasImage={Boolean(displayImg)}
                                compact
                                onSuccess={(newUrl) => {
                                  setImageOverrides((prev) => ({
                                    ...prev,
                                    [name.toLowerCase()]: newUrl,
                                  }));
                                  onImageUpdated?.(newUrl, name);
                                }}
                              />
                            )}
                          </div>
                          {row.specification && (
                            <div className="text-xs text-slate-500 mt-0.5 max-w-md whitespace-pre-line">
                              {row.specification}
                            </div>
                          )}
                          {row.sourceRowLocation === 'Available Stock' && (
                            <span className="inline-block mt-1 text-[11px] font-medium px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                              Available Stock
                            </span>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="py-2.5 px-4 text-slate-600 text-xs font-medium">{type}</td>
                    {showLocationColumn && (
                      <td className="py-2.5 px-4 text-slate-600 text-xs">
                        <div className="font-medium text-slate-800">{row.roomName}</div>
                        <div>
                          {row.blockName} · {row.floorName}
                        </div>
                      </td>
                    )}
                    <td className="py-2.5 px-4 text-right">
                      <span className="inline-flex items-center justify-center min-w-[2.25rem] px-2.5 py-0.5 rounded-md text-sm font-bold bg-slate-100 text-slate-900">
                        {formatNumber(row.quantity)}
                      </span>
                    </td>
                    <td className="py-2.5 px-4">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${getStatusBadgeClass(
                          row.status,
                          row.condition
                        )}`}
                      >
                        {row.condition || row.status || 'Good'}
                      </span>
                    </td>
                    {renderActions && (
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        {renderActions(row)}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
