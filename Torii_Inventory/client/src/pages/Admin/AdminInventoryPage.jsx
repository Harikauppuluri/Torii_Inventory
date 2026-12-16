import { useState, useMemo } from 'react';
import {
  Plus,
  SlidersHorizontal,
  ArrowRightLeft,
  Edit3,
  UserPlus,
  AlertTriangle,
  Archive,
  Loader2,
  Image as ImageIcon,
} from 'lucide-react';
import { adminApi } from '../../services/api';
import { useFetch } from '../../hooks/useFetch';
import { useToast } from '../../context/ToastContext';
import DashboardCards from '../../components/DashboardCards';
import FilterDropdown from '../../components/FilterDropdown';
import InventoryTable from '../../components/InventoryTable';
import AddInventoryModal from '../../components/AddInventoryModal';
import EditInventoryModal from '../../components/EditInventoryModal';
import QuantityAdjustmentModal from '../../components/QuantityAdjustmentModal';
import TransferInventoryModal from '../../components/TransferInventoryModal';
import IssueStaffModal from '../../components/IssueStaffModal';
import RecordDamageModal from '../../components/RecordDamageModal';
import ManageImagesModal from '../../components/ManageImagesModal';
import ConfirmationDialog from '../../components/ConfirmationDialog';

export default function AdminInventoryPage() {
  const { addToast } = useToast();
  const [blockFilter, setBlockFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [reviewOnly, setReviewOnly] = useState(false);

  const [showAdd, setShowAdd] = useState(false);
  const [showImages, setShowImages] = useState(false);
  const [adjustItem, setAdjustItem] = useState(null);
  const [editItem, setEditItem] = useState(null);
  const [transferItem, setTransferItem] = useState(null);
  const [issueItem, setIssueItem] = useState(null);
  const [damageItem, setDamageItem] = useState(null);
  const [archiveTarget, setArchiveTarget] = useState(null);
  const [archiving, setArchiving] = useState(false);

  const { data: dashData, reload: reloadDash } = useFetch(() => adminApi.getDashboard(), []);
  const { data: locData, reload: reloadLocs } = useFetch(() => adminApi.getLocations(), []);
  const {
    data: invData,
    loading,
    reload: reloadInv,
  } = useFetch(
    () =>
      adminApi.getInventory({
        blockName: blockFilter || undefined,
        status: statusFilter || undefined,
        needsReview: reviewOnly ? 'true' : undefined,
      }),
    [blockFilter, statusFilter, reviewOnly]
  );

  const refreshAll = () => {
    reloadDash();
    reloadLocs();
    reloadInv();
  };

  const locations = locData?.locations || [];
  const blockOptions = useMemo(() => [...new Set(locations.map((l) => l.blockName))], [locations]);

  const handleArchiveConfirm = async () => {
    if (!archiveTarget) return;
    setArchiving(true);
    try {
      await adminApi.deleteOrArchive(archiveTarget.allocationId, true, 'Archived by administrator');
      addToast('Inventory record archived while preserving transaction history.');
      setArchiveTarget(null);
      refreshAll();
    } catch (err) {
      addToast(err.response?.data?.error || 'Failed to archive record', 'error');
    } finally {
      setArchiving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Manage Inventory</h1>
          <p className="text-sm text-slate-500">
            Add stock, adjust quantities, transfer across rooms, issue to staff, or record damage.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setShowImages(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-orange-700 bg-orange-50 border border-orange-200 rounded-lg hover:bg-orange-100"
          >
            <ImageIcon className="w-4 h-4" />
            <span>Manage Pictures</span>
          </button>
          <button
            onClick={() => setShowAdd(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-orange-600 rounded-lg hover:bg-orange-700 shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span>Add New Inventory</span>
          </button>
        </div>
      </div>

      <DashboardCards summary={dashData?.summary} />

      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <FilterDropdown
            label="Block"
            value={blockFilter}
            onChange={setBlockFilter}
            options={blockOptions}
            allLabel="All Blocks"
          />
          <FilterDropdown
            label="Status"
            value={statusFilter}
            onChange={setStatusFilter}
            options={['Issued', 'Available', 'Damaged']}
            allLabel="All Statuses"
          />
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg cursor-pointer">
            <input
              type="checkbox"
              checked={reviewOnly}
              onChange={(e) => setReviewOnly(e.target.checked)}
              className="rounded border-slate-300 text-orange-600"
            />
            <span>
              Needs Review ({dashData?.summary?.needsReviewCount || 0})
            </span>
          </label>
        </div>
      </div>

      {loading ? (
        <div className="py-16 flex items-center justify-center gap-2 text-slate-500">
          <Loader2 className="w-5 h-5 animate-spin text-orange-600" />
          <span>Loading inventory allocations...</span>
        </div>
      ) : (
        <InventoryTable
          items={invData?.items || []}
          stockTypes={invData?.stockTypes || []}
          showLocationColumn
          renderActions={(row) => (
            <div className="inline-flex items-center gap-1">
              <button
                onClick={() => setAdjustItem(row)}
                title="Increase / Reduce Quantity"
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium text-orange-700 bg-orange-50 hover:bg-orange-100 border border-orange-100"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>+/- Qty</span>
              </button>
              <button
                onClick={() => setTransferItem(row)}
                title="Transfer / Move to Available Stock"
                className="p-1.5 rounded-md text-slate-600 hover:bg-slate-100"
              >
                <ArrowRightLeft className="w-4 h-4" />
              </button>
              {row.locationType !== 'Staff Usage' && (
                <button
                  onClick={() => setIssueItem(row)}
                  title="Issue to Staff"
                  className="p-1.5 rounded-md text-emerald-600 hover:bg-emerald-50"
                >
                  <UserPlus className="w-4 h-4" />
                </button>
              )}
              <button
                onClick={() => setEditItem(row)}
                title="Edit Details & Specifications"
                className="p-1.5 rounded-md text-slate-600 hover:bg-slate-100"
              >
                <Edit3 className="w-4 h-4" />
              </button>
              <button
                onClick={() => setDamageItem(row)}
                title="Record Damage"
                className="p-1.5 rounded-md text-rose-600 hover:bg-rose-50"
              >
                <AlertTriangle className="w-4 h-4" />
              </button>
              <button
                onClick={() => setArchiveTarget(row)}
                title="Archive Record"
                className="p-1.5 rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <Archive className="w-4 h-4" />
              </button>
            </div>
          )}
        />
      )}

      <AddInventoryModal
        open={showAdd}
        onClose={() => setShowAdd(false)}
        locations={locations}
        stockTypes={invData?.stockTypes || []}
        stockNames={invData?.stockNames || []}
        onSuccess={refreshAll}
      />
      <ManageImagesModal
        open={showImages}
        onClose={() => setShowImages(false)}
        onSuccess={refreshAll}
      />
      <QuantityAdjustmentModal
        item={adjustItem}
        onClose={() => setAdjustItem(null)}
        onSuccess={refreshAll}
      />
      <EditInventoryModal
        item={editItem}
        onClose={() => setEditItem(null)}
        onSuccess={refreshAll}
      />
      <TransferInventoryModal
        item={transferItem}
        locations={locations}
        onClose={() => setTransferItem(null)}
        onSuccess={refreshAll}
      />
      <IssueStaffModal
        item={issueItem}
        onClose={() => setIssueItem(null)}
        onSuccess={refreshAll}
      />
      <RecordDamageModal
        item={damageItem}
        onClose={() => setDamageItem(null)}
        onSuccess={refreshAll}
      />
      <ConfirmationDialog
        open={Boolean(archiveTarget)}
        title="Archive Inventory Record"
        message={`Archive "${archiveTarget?.stockName || archiveTarget?.stockType}" at ${archiveTarget?.roomName}? Transaction audit history will remain preserved.`}
        confirmLabel="Archive Record"
        loading={archiving}
        onConfirm={handleArchiveConfirm}
        onCancel={() => setArchiveTarget(null)}
      />
    </div>
  );
}
