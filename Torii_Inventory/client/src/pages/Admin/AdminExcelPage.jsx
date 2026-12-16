import { useMemo, useState } from 'react';
import {
  FileSpreadsheet,
  Download,
  Building2,
  School,
  Layers,
  Loader2,
  Search,
} from 'lucide-react';
import { adminApi } from '../../services/api';
import { useFetch } from '../../hooks/useFetch';
import { useToast } from '../../context/ToastContext';
import { formatNumber } from '../../utils/formatters';

const TORII_DOWNLOADS = [
  {
    key: 'torii-1f',
    title: 'Torii Block – 1st Floor',
    subtitle: 'Staff Cabins 1–7, Outdoor Inventory, Seminar Hall & Common Passage',
  },
  {
    key: 'torii-2f',
    title: 'Torii Block – 2nd Floor',
    subtitle: 'Staff Cabins 1–2, Outdoor Inventory & Classroom 206',
  },
  {
    key: 'torii-all',
    title: 'Entire Torii Block',
    subtitle: 'Combined 1st Floor + 2nd Floor Torii Block',
  },
];

const EXAM_DOWNLOADS = [
  {
    key: 'exam-2f',
    title: 'Examination Block – 2nd Floor',
    subtitle: '2nd Floor Examination Block complete stock & category totals',
  },
  {
    key: 'exam-3f',
    title: 'Examination Block – 3rd Floor',
    subtitle: '3rd Floor Examination Block complete stock & category totals',
  },
  {
    key: 'exam-all',
    title: 'Entire Examination Block',
    subtitle: 'Combined 2nd Floor + 3rd Floor Examination Block',
  },
];

const SCOPE_OPTIONS = [
  { key: 'full', label: 'Full Excel (Torii + Examination)' },
  { key: 'torii-1f', label: 'Torii – 1st Floor' },
  { key: 'torii-2f', label: 'Torii – 2nd Floor' },
  { key: 'torii-all', label: 'Entire Torii Block' },
  { key: 'exam-2f', label: 'Exam – 2nd Floor' },
  { key: 'exam-3f', label: 'Exam – 3rd Floor' },
  { key: 'exam-all', label: 'Entire Examination Block' },
];

export default function AdminExcelPage() {
  const { addToast } = useToast();
  const { data, loading, error } = useFetch(() => adminApi.getExcelSummary(), []);
  const [busyScope, setBusyScope] = useState('');
  const [previewScope, setPreviewScope] = useState('full');
  const [search, setSearch] = useState('');

  const handleDownload = async (scopeKey) => {
    const scopeInfo = data?.scopes?.[scopeKey];
    setBusyScope(scopeKey);
    try {
      const blob = await adminApi.exportScopedExcel(scopeKey);
      const url = window.URL.createObjectURL(new Blob([blob]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', scopeInfo?.fileName || `Torii_Inventory_${scopeKey}.xlsx`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      addToast(`Downloaded ${scopeInfo?.title || scopeKey} Excel.`);
    } catch {
      addToast('Failed to download Excel file.', 'error');
    } finally {
      setBusyScope('');
    }
  };

  const activeScopeData = data?.scopes?.[previewScope] || null;

  const filteredCategories = useMemo(() => {
    if (!activeScopeData?.categoryTotals) return [];
    const q = search.trim().toLowerCase();
    if (!q) return activeScopeData.categoryTotals;
    return activeScopeData.categoryTotals.filter((c) =>
      [c.stockType, c.category, c.itemsList].join(' ').toLowerCase().includes(q)
    );
  }, [activeScopeData, search]);

  const filteredStockTypes = useMemo(() => {
    if (!activeScopeData?.stockTypeTotals) return [];
    const q = search.trim().toLowerCase();
    if (!q) return activeScopeData.stockTypeTotals;
    return activeScopeData.stockTypeTotals.filter((t) =>
      t.stockType.toLowerCase().includes(q)
    );
  }, [activeScopeData, search]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24 text-slate-500 gap-2">
        <Loader2 className="w-5 h-5 animate-spin text-orange-600" />
        <span>Preparing Excel reports...</span>
      </div>
    );
  }

  if (error || !data?.scopes) {
    return (
      <div className="bg-rose-50 border border-rose-200 text-rose-700 p-4 rounded-xl text-sm">
        {error || 'Failed to load Excel summaries.'}
      </div>
    );
  }

  const fullInfo = data.scopes.full;

  const renderDownloadList = (items, IconComponent, accentBg, accentText) => (
    <div className="bg-white border border-slate-200 rounded-xl shadow-sm divide-y divide-slate-100 overflow-hidden">
      {items.map((item) => {
        const info = data.scopes[item.key];
        const isBusy = busyScope === item.key;
        return (
          <div
            key={item.key}
            className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div
                className={`w-10 h-10 rounded-lg border flex items-center justify-center shrink-0 ${accentBg} ${accentText}`}
              >
                <IconComponent className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold text-slate-900">{item.title}</div>
                <div className="text-xs text-slate-500">{item.subtitle}</div>
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0 self-end sm:self-center">
              <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-xs font-bold text-slate-800">
                {formatNumber(info?.grandTotal || 0)} units
              </span>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => handleDownload(item.key)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 shadow-sm"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{isBusy ? 'Preparing...' : 'Download Excel'}</span>
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Excel Downloads</h1>
        <p className="text-sm text-slate-500">
          Admin-only spreadsheets with live Category Overall Totals (e.g., Visitor Chairs, Staff Chairs, Plastic Chairs), Stock Type Totals, Floor Summaries, and Room-Wise Details.
        </p>
      </div>

      {/* Full Combined Excel Highlight */}
      <div className="bg-orange-600 text-white rounded-xl p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
            <FileSpreadsheet className="w-6 h-6 text-white" />
          </div>
          <div>
            <div className="text-base font-bold">Full Excel (Torii Block + Examination Block)</div>
            <div className="text-xs text-orange-100">
              Complete combined workbook covering all floors of Torii Block & Examination Block ({formatNumber(fullInfo?.grandTotal || 0)} units)
            </div>
          </div>
        </div>
        <button
          type="button"
          disabled={busyScope === 'full'}
          onClick={() => handleDownload('full')}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold text-orange-700 bg-white hover:bg-orange-50 disabled:opacity-50 shadow-sm shrink-0"
        >
          <Download className="w-4 h-4" />
          <span>{busyScope === 'full' ? 'Preparing...' : 'Download Full Excel'}</span>
        </button>
      </div>

      {/* Torii Block & Examination Block Floor-wise + Entire Block Excels */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="space-y-2.5">
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-600 flex items-center gap-2">
            <Building2 className="w-4 h-4 text-orange-600" />
            <span>Torii Block Excel Files</span>
          </h2>
          {renderDownloadList(
            TORII_DOWNLOADS,
            Layers,
            'bg-orange-50 border-orange-100',
            'text-orange-600'
          )}
        </div>

        <div className="space-y-2.5">
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-600 flex items-center gap-2">
            <School className="w-4 h-4 text-violet-600" />
            <span>Examination Block Excel Files</span>
          </h2>
          {renderDownloadList(
            EXAM_DOWNLOADS,
            Layers,
            'bg-violet-50 border-violet-100',
            'text-violet-600'
          )}
        </div>
      </div>

      {/* Live Consolidated Category & Stock-Type Preview */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-slate-50">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Consolidated Overall Totals Preview
            </h2>
            <p className="text-xs text-slate-500">
              Exact summary numbers exported inside Sheet 1 & Sheet 2 (e.g., search &ldquo;Chair&rdquo; to see Visitor, Staff, Plastic & Student Chair totals).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              aria-label="Preview Excel Scope"
              value={previewScope}
              onChange={(e) => setPreviewScope(e.target.value)}
              className="px-3 py-2 text-xs font-semibold border border-slate-300 rounded-lg bg-white text-slate-800"
            >
              {SCOPE_OPTIONS.map((opt) => (
                <option key={opt.key} value={opt.key}>
                  {opt.label} ({formatNumber(data.scopes[opt.key]?.grandTotal || 0)})
                </option>
              ))}
            </select>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter e.g. Chair, Visitor, Table..."
                className="pl-8 pr-3 py-2 text-xs border border-slate-300 rounded-lg bg-white w-56"
              />
            </div>
          </div>
        </div>

        <div className="p-5 grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Stock Type Overall Totals */}
          <div className="lg:col-span-1 border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 text-xs font-bold uppercase tracking-wider text-slate-700">
              Stock Type Overall
            </div>
            <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto">
              {filteredStockTypes.map((st) => (
                <div key={st.stockType} className="px-4 py-2.5 flex items-center justify-between text-sm">
                  <span className="font-semibold text-slate-800">{st.stockType}</span>
                  <span className="px-2 py-0.5 rounded bg-slate-100 font-bold text-slate-900">
                    {formatNumber(st.totalQuantity)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Category Overall Totals (Visitor Chair, Staff Chair, Plastic Chair, etc.) */}
          <div className="lg:col-span-2 border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                Category Overall Totals ({activeScopeData?.title})
              </span>
              <span className="text-xs font-bold text-orange-700">
                Grand Total: {formatNumber(activeScopeData?.grandTotal || 0)}
              </span>
            </div>
            <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto">
              {filteredCategories.map((cat) => (
                <div
                  key={`${cat.stockType}-${cat.category}`}
                  className="px-4 py-2.5 flex items-center justify-between gap-3 text-sm"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold px-2 py-0.5 rounded bg-orange-50 text-orange-700">
                        {cat.stockType}
                      </span>
                      <span className="font-semibold text-slate-900">{cat.category}</span>
                    </div>
                    <div className="text-xs text-slate-500 truncate mt-0.5">{cat.itemsList}</div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {cat.damagedQuantity > 0 && (
                      <span className="text-[11px] px-2 py-0.5 rounded bg-rose-50 text-rose-700 font-medium">
                        {cat.damagedQuantity} Damaged
                      </span>
                    )}
                    <span className="px-2.5 py-0.5 rounded bg-slate-100 font-bold text-slate-900">
                      {formatNumber(cat.totalQuantity)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
