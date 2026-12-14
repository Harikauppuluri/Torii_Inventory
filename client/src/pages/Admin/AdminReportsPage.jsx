import { useState } from 'react';
import { Download, CheckCircle2, AlertTriangle, Loader2 } from 'lucide-react';
import { adminApi } from '../../services/api';
import { useFetch } from '../../hooks/useFetch';
import { useToast } from '../../context/ToastContext';
import FilterDropdown from '../../components/FilterDropdown';
import { formatNumber } from '../../utils/formatters';

export default function AdminReportsPage() {
  const { addToast } = useToast();
  const { data, loading } = useFetch(() => adminApi.getReports(), []);
  const [blockName, setBlockName] = useState('');
  const [stockType, setStockType] = useState('');
  const [condition, setCondition] = useState('');
  const [exporting, setExporting] = useState(false);

  const handleExport = async () => {
    setExporting(true);
    try {
      const blob = await adminApi.exportExcel({
        blockName: blockName || undefined,
        stockType: stockType || undefined,
        condition: condition || undefined,
      });
      const url = window.URL.createObjectURL(new Blob([blob]));
      const a = document.createElement('a');
      a.href = url;
      a.download = `Torii_Inventory_Admin_Report_${new Date().toISOString().slice(0, 10)}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      addToast('Excel report downloaded.');
    } catch {
      addToast('Failed to export Excel report.', 'error');
    } finally {
      setExporting(false);
    }
  };

  if (loading) {
    return (
      <div className="py-24 flex items-center justify-center gap-2 text-slate-500">
        <Loader2 className="w-5 h-5 animate-spin text-indigo-600" />
        <span>Loading reports and Excel reconciliation...</span>
      </div>
    );
  }

  const metrics = data?.liveMetrics;
  const recon = data?.importReconciliation;
  const stockTypes = (metrics?.stockByType || []).map((s) => s.stockType).sort();

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Reports & Reconciliation</h1>
          <p className="text-sm text-slate-500">
            Generate filtered Excel reports and verify workbook migration reconciliation.
          </p>
        </div>
        <button
          onClick={handleExport}
          disabled={exporting}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-50"
        >
          <Download className="w-4 h-4" />
          <span>{exporting ? 'Generating...' : 'Export Admin Excel (.xlsx)'}</span>
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex flex-wrap gap-3">
        <FilterDropdown
          label="Block"
          value={blockName}
          onChange={setBlockName}
          options={['Torii Block', 'Examination Block', 'Staff Usage', 'Available Stock']}
          allLabel="All Blocks"
        />
        <FilterDropdown
          label="Stock Type"
          value={stockType}
          onChange={setStockType}
          options={stockTypes}
          allLabel="All Types"
        />
        <FilterDropdown
          label="Condition"
          value={condition}
          onChange={setCondition}
          options={['Available', 'Damaged']}
          allLabel="All Conditions"
        />
      </div>

      {recon && (
        <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/50">
            <div className="flex items-center gap-2">
              {recon.validationPassed ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-600" />
              ) : (
                <AlertTriangle className="w-5 h-5 text-amber-600" />
              )}
              <h2 className="text-base font-semibold text-slate-900">
                Excel Source Reconciliation Report ({recon.sourceFile})
              </h2>
            </div>
            <span
              className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                recon.validationPassed
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-amber-50 text-amber-700 border border-amber-200'
              }`}
            >
              {recon.validationPassed ? '100% Validated' : 'Discrepancies Found'}
            </span>
          </div>

          <div className="p-5 space-y-5">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                <div className="text-xs text-slate-500">Excel vs Imported Total</div>
                <div className="mt-1 font-bold text-slate-900">
                  {formatNumber(recon.summaryMetrics.sourceTotalUnits)} /{' '}
                  {formatNumber(recon.summaryMetrics.dbTotalUnits)}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                <div className="text-xs text-slate-500">Issued Units</div>
                <div className="mt-1 font-bold text-slate-900">
                  {formatNumber(recon.summaryMetrics.sourceIssuedUnits)} /{' '}
                  {formatNumber(recon.summaryMetrics.dbIssuedUnits)}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                <div className="text-xs text-slate-500">Available (16 Store + 1 Floor)</div>
                <div className="mt-1 font-bold text-emerald-700">
                  {formatNumber(recon.summaryMetrics.sourceAvailableUnits)} /{' '}
                  {formatNumber(recon.summaryMetrics.dbAvailableUnits)}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                <div className="text-xs text-slate-500">Damaged Units</div>
                <div className="mt-1 font-bold text-rose-600">
                  {formatNumber(recon.summaryMetrics.sourceDamagedUnits)} /{' '}
                  {formatNumber(recon.summaryMetrics.dbDamagedUnits)}
                </div>
              </div>
            </div>

            <div className="p-4 rounded-lg bg-indigo-50/60 border border-indigo-100 space-y-1.5 text-xs text-indigo-950">
              <div className="font-semibold text-sm mb-1">Reconciliation Notes</div>
              {(recon.reconciliationNotes || []).map((note, idx) => (
                <p key={idx}>• {note}</p>
              ))}
            </div>

            <div>
              <h3 className="text-sm font-semibold text-slate-900 mb-2">
                Location-Wise Source vs Imported Comparison
              </h3>
              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                      <th className="py-2.5 px-3">Source Section</th>
                      <th className="py-2.5 px-3 text-right">Excel Total</th>
                      <th className="py-2.5 px-3 text-right">Imported Total</th>
                      <th className="py-2.5 px-3 text-right">Issued</th>
                      <th className="py-2.5 px-3 text-right">Available</th>
                      <th className="py-2.5 px-3 text-center">Match</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(recon.locationComparison || []).map((loc) => (
                      <tr key={loc.sectionName}>
                        <td className="py-2 px-3 font-medium text-slate-900">{loc.sectionName}</td>
                        <td className="py-2 px-3 text-right">{formatNumber(loc.sourceTotal)}</td>
                        <td className="py-2 px-3 text-right font-semibold">
                          {formatNumber(loc.dbTotal)}
                        </td>
                        <td className="py-2 px-3 text-right">{formatNumber(loc.dbIssued)}</td>
                        <td className="py-2 px-3 text-right text-emerald-700">
                          {formatNumber(loc.dbAvailable)}
                        </td>
                        <td className="py-2 px-3 text-center">
                          {loc.matched ? (
                            <span className="text-emerald-600 font-semibold">OK</span>
                          ) : (
                            <span className="text-rose-600 font-semibold">Mismatch</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
