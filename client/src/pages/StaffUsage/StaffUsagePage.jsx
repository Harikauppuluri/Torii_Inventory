import { useState } from 'react';
import {
  Shield,
  Users,
  Loader2,
  RotateCcw,
  Plus,
  Edit3,
  Trash2,
  Image as ImageIcon,
} from 'lucide-react';
import { publicApi, adminApi } from '../../services/api';
import { useFetch } from '../../hooks/useFetch';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import SearchBar from '../../components/SearchBar';
import ReturnStaffModal from '../../components/ReturnStaffModal';
import StaffAssetModal, { toDateInputValue } from '../../components/StaffAssetModal';
import ConfirmationDialog from '../../components/ConfirmationDialog';
import InlineImageButton from '../../components/InlineImageButton';
import { formatNumber, getStatusBadgeClass } from '../../utils/formatters';

export default function StaffUsagePage() {
  const { isAdmin } = useAuth();
  const { addToast } = useToast();
  const [search, setSearch] = useState('');
  const [returnTarget, setReturnTarget] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [savingDateId, setSavingDateId] = useState('');

  const { data: summaryData, loading: sumLoading, reload: reloadSummary } = useFetch(
    () => publicApi.getStaffSummary(),
    [],
    { cacheKey: 'public:staff-summary' }
  );

  const {
    data: adminStaffData,
    loading: adminLoading,
    reload: reloadAdminStaff,
  } = useFetch(
    () => (isAdmin ? adminApi.getStaffAssets() : Promise.resolve(null)),
    [isAdmin]
  );

  const { data: locData } = useFetch(
    () => (isAdmin ? adminApi.getLocations() : Promise.resolve({ locations: [] })),
    [isAdmin]
  );

  const { data: availInvData, reload: reloadAvail } = useFetch(
    () => (isAdmin ? adminApi.getInventory({ status: 'Available' }) : Promise.resolve({ items: [] })),
    [isAdmin]
  );

  const refreshAll = () => {
    reloadSummary();
    reloadAdminStaff();
    reloadAvail();
  };

  const handleInlineDateChange = async (sa, field, value) => {
    setSavingDateId(`${sa._id}-${field}`);
    try {
      await adminApi.updateStaffAsset(sa._id, {
        [field]: value || (field === 'returnDate' ? null : ''),
        reason: `Updated ${field === 'issuedDate' ? 'issued date' : 'return date'} via calendar`,
      });
      addToast(
        `${field === 'issuedDate' ? 'Issued Date' : 'Return Date'} updated for ${sa.employeeName}.`
      );
      refreshAll();
    } catch (err) {
      addToast(err.response?.data?.error || 'Failed to update date', 'error');
    } finally {
      setSavingDateId('');
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await adminApi.deleteStaffAsset(deleteTarget._id);
      addToast(`Removed staff record for ${deleteTarget.employeeName}.`);
      setDeleteTarget(null);
      refreshAll();
    } catch (err) {
      addToast(err.response?.data?.error || 'Failed to delete record', 'error');
    } finally {
      setDeleting(false);
    }
  };

  if (sumLoading || (isAdmin && adminLoading)) {
    return (
      <div className="flex items-center justify-center py-24 text-slate-500 gap-2">
        <Loader2 className="w-5 h-5 animate-spin text-orange-600" />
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
        <div className="flex flex-wrap items-center gap-3">
          <div className="px-4 py-2 rounded-lg bg-white border border-slate-200 text-sm font-semibold text-slate-800">
            Active Staff Units:{' '}
            <span className="text-orange-600">
              {formatNumber(summaryData?.totalQuantity || 0)}
            </span>
          </div>
          <div className="px-4 py-2 rounded-lg bg-rose-50 border border-rose-200 text-sm font-semibold text-rose-700">
            Damaged: {formatNumber(summaryData?.damagedCount || 0)}
          </div>
          {isAdmin && (
            <button
              type="button"
              onClick={() => {
                setEditTarget(null);
                setModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold text-white bg-orange-600 hover:bg-orange-700 shadow-sm"
            >
              <Plus className="w-4 h-4" />
              <span>Add / Issue Staff Inventory</span>
            </button>
          )}
        </div>
      </div>

      {!isAdmin && (
        <div className="flex items-start gap-3 p-4 rounded-xl bg-orange-50/70 border border-orange-200 text-sm text-orange-900">
          <Shield className="w-5 h-5 text-orange-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-medium">Privacy Protection Active</p>
            <p className="text-xs text-orange-800 mt-0.5">
              {summaryData?.privacyNotice ||
                'Employee names and private device identifiers are visible only to authenticated administrators.'}
            </p>
          </div>
        </div>
      )}

      {isAdmin ? (
        <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/50">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
              <Users className="w-4 h-4 text-orange-600" />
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
                  <th className="py-3 px-4">Date Issued</th>
                  <th className="py-3 px-4">Return Date</th>
                  <th className="py-3 px-4">Status / Condition</th>
                  <th className="py-3 px-4">Remarks</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {adminAssets.map((sa) => (
                  <tr key={sa._id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-medium text-slate-900">{sa.employeeName}</td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-md border border-slate-200 bg-slate-50 flex items-center justify-center overflow-hidden shrink-0">
                          {sa.imageUrl ? (
                            <img
                              src={sa.imageUrl}
                              alt={sa.displayName || sa.inventoryItemId?.stockName}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <ImageIcon className="w-4 h-4 text-slate-300" />
                          )}
                        </div>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-medium text-slate-800">
                              {sa.displayName || sa.inventoryItemId?.stockName}
                            </span>
                            <InlineImageButton
                              label={sa.displayName || sa.inventoryItemId?.stockName}
                              hasImage={Boolean(sa.imageUrl)}
                              compact
                              onSuccess={refreshAll}
                            />
                          </div>
                          <div className="text-xs text-slate-500">{sa.inventoryItemId?.stockType}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right font-bold">{sa.quantity}</td>
                    <td className="py-3 px-4 text-xs text-slate-600 max-w-xs whitespace-pre-line">
                      {sa.specification || '—'}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700 whitespace-nowrap">
                      <input
                        type="date"
                        aria-label={`Issued Date for ${sa.employeeName}`}
                        value={toDateInputValue(sa.issuedDate)}
                        disabled={savingDateId === `${sa._id}-issuedDate`}
                        onChange={(e) => handleInlineDateChange(sa, 'issuedDate', e.target.value)}
                        className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-orange-500 disabled:opacity-50"
                      />
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700 whitespace-nowrap">
                      <input
                        type="date"
                        aria-label={`Return Date for ${sa.employeeName}`}
                        value={toDateInputValue(sa.returnDate)}
                        disabled={savingDateId === `${sa._id}-returnDate`}
                        onChange={(e) => handleInlineDateChange(sa, 'returnDate', e.target.value)}
                        className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-orange-500 disabled:opacity-50"
                      />
                    </td>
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
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEditTarget(sa);
                            setModalOpen(true);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-orange-700 bg-orange-50 border border-orange-200 rounded-md hover:bg-orange-100"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                        {sa.returnStatus !== 'Returned' && (
                          <button
                            type="button"
                            onClick={() => setReturnTarget(sa)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-100"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Return</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(sa)}
                          className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium text-rose-600 bg-white border border-rose-200 rounded-md hover:bg-rose-50"
                          title="Delete staff assignment"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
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
                  <th className="py-3 px-4">Issued Date</th>
                  <th className="py-3 px-4">Return Date</th>
                  <th className="py-3 px-4 text-right">Good Condition</th>
                  <th className="py-3 px-4 text-right">Damaged</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(summaryData?.aggregatedItems || []).map((row) => (
                  <tr key={`${row.stockType}-${row.stockName}`} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 text-slate-700">{row.stockType}</td>
                    <td className="py-3 px-4 font-medium text-slate-900">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-md border border-slate-200 bg-slate-50 flex items-center justify-center overflow-hidden shrink-0">
                          {row.imageUrl ? (
                            <img
                              src={row.imageUrl}
                              alt={row.stockName}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <ImageIcon className="w-3.5 h-3.5 text-slate-300" />
                          )}
                        </div>
                        <span>{row.stockName}</span>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right font-bold text-slate-900">
                      {formatNumber(row.totalQuantity)}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                      {row.issuedDates?.length ? row.issuedDates.join(', ') : '—'}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                      {row.returnDates?.length ? row.returnDates.join(', ') : '—'}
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
        onSuccess={refreshAll}
      />

      {isAdmin && (
        <>
          <StaffAssetModal
            open={modalOpen}
            staffAsset={editTarget}
            availableAllocations={availInvData?.items || []}
            onClose={() => {
              setModalOpen(false);
              setEditTarget(null);
            }}
            onSuccess={refreshAll}
          />
          <ConfirmationDialog
            open={Boolean(deleteTarget)}
            title="Remove Staff Assignment"
            message={`Remove "${deleteTarget?.inventoryItemId?.stockName || 'item'}" assigned to ${deleteTarget?.employeeName}?`}
            confirmLabel="Yes, Remove"
            loading={deleting}
            onConfirm={handleDeleteConfirm}
            onCancel={() => setDeleteTarget(null)}
          />
        </>
      )}
    </div>
  );
}
