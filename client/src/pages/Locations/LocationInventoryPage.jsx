import { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  ChevronRight,
  Loader2,
  Plus,
  Minus,
  SlidersHorizontal,
  Edit3,
  Trash2,
} from 'lucide-react';
import { publicApi, adminApi } from '../../services/api';
import { useFetch } from '../../hooks/useFetch';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import InventoryTable from '../../components/InventoryTable';
import AddInventoryModal from '../../components/AddInventoryModal';
import EditInventoryModal from '../../components/EditInventoryModal';
import QuantityAdjustmentModal from '../../components/QuantityAdjustmentModal';
import ConfirmationDialog from '../../components/ConfirmationDialog';
import { formatNumber } from '../../utils/formatters';

export default function LocationInventoryPage() {
  const { locationId } = useParams();
  const { isAuthenticated } = useAuth();
  const { addToast } = useToast();
  const [showAdd, setShowAdd] = useState(false);
  const [adjustItem, setAdjustItem] = useState(null);
  const [editItem, setEditItem] = useState(null);
  const [removeTarget, setRemoveTarget] = useState(null);
  const [removing, setRemoving] = useState(false);
  const [busyId, setBusyId] = useState('');

  const { data, loading, error, reload } = useFetch(
    () => publicApi.getLocationInventory(locationId),
    [locationId],
    { cacheKey: `public:location:${locationId}` }
  );

  const { data: adminLocData } = useFetch(
    () => (isAuthenticated && showAdd ? adminApi.getLocations() : Promise.resolve({ locations: [] })),
    [isAuthenticated, showAdd]
  );

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24 text-slate-500 gap-2">
        <Loader2 className="w-5 h-5 animate-spin text-orange-600" />
        <span>Loading room inventory...</span>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="bg-rose-50 border border-rose-200 text-rose-700 p-4 rounded-xl text-sm">
        {error || 'Location not found.'}
      </div>
    );
  }

  const { location, totalQuantity, stockTypes, items } = data;
  const blockSlug = location.blockName.toLowerCase().replace(/\s+/g, '-');

  const enrichForAdmin = (row) => ({
    ...row,
    locationId: location._id,
    blockName: location.blockName,
    floorName: location.floorName,
    roomName: location.roomName,
  });

  const handleQuickQty = async (row, mode) => {
    setBusyId(`${row.allocationId}-${mode}`);
    try {
      await adminApi.adjustQuantity(row.allocationId, {
        mode,
        amount: 1,
        reason: `Quick ${mode === 'increase' ? '+1' : '-1'} in ${location.roomName}`,
      });
      addToast(`${mode === 'increase' ? 'Added 1' : 'Reduced 1'} ${row.displayName || row.stockName}.`);
      reload();
    } catch (err) {
      addToast(err.response?.data?.error || 'Could not update quantity', 'error');
    } finally {
      setBusyId('');
    }
  };

  const handleRemoveConfirm = async () => {
    if (!removeTarget) return;
    setRemoving(true);
    try {
      await adminApi.deleteOrArchive(
        removeTarget.allocationId,
        true,
        `Removed from ${location.roomName}`
      );
      addToast(`Removed ${removeTarget.displayName || removeTarget.stockName}.`);
      setRemoveTarget(null);
      reload();
    } catch (err) {
      addToast(err.response?.data?.error || 'Failed to remove item', 'error');
    } finally {
      setRemoving(false);
    }
  };

  return (
    <div className="space-y-6">
      <nav className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
        <Link to="/" className="hover:text-orange-600">
          Dashboard
        </Link>
        <ChevronRight className="w-3.5 h-3.5" />
        <Link to={`/blocks/${blockSlug}`} className="hover:text-orange-600">
          {location.blockName}
        </Link>
        <ChevronRight className="w-3.5 h-3.5" />
        <span>{location.floorName}</span>
        <ChevronRight className="w-3.5 h-3.5" />
        <span>{location.inventorySection}</span>
        <ChevronRight className="w-3.5 h-3.5" />
        <span className="font-medium text-slate-800">{location.roomName}</span>
      </nav>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{location.roomName}</h1>
          <p className="text-sm text-slate-500">
            {location.blockName} → {location.floorName} → {location.inventorySection}
            {location.originalLocationName &&
            location.originalLocationName !== location.roomName
              ? ` (Source name: ${location.originalLocationName})`
              : ''}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="px-4 py-2 rounded-lg bg-white border border-slate-200 text-sm font-semibold text-slate-800">
            Total Units: <span className="text-orange-600">{formatNumber(totalQuantity)}</span>
          </div>
          {isAuthenticated && (
            <button
              onClick={() => setShowAdd(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium text-white bg-orange-600 hover:bg-orange-700"
            >
              <Plus className="w-4 h-4" />
              <span>Add New Item</span>
            </button>
          )}
        </div>
      </div>

      <InventoryTable
        items={items}
        stockTypes={stockTypes}
        renderActions={
          isAuthenticated
            ? (row) => (
                <div className="inline-flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={row.quantity <= 0 || busyId === `${row.allocationId}-decrease`}
                    onClick={() => handleQuickQty(row, 'decrease')}
                    className="inline-flex items-center gap-0.5 px-2 py-1 rounded-md text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 disabled:opacity-40"
                    title="Reduce by 1"
                  >
                    <Minus className="w-3 h-3" />
                    <span>1</span>
                  </button>
                  <button
                    type="button"
                    disabled={busyId === `${row.allocationId}-increase`}
                    onClick={() => handleQuickQty(row, 'increase')}
                    className="inline-flex items-center gap-0.5 px-2 py-1 rounded-md text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100"
                    title="Add 1"
                  >
                    <Plus className="w-3 h-3" />
                    <span>1</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAdjustItem(enrichForAdmin(row))}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-orange-50 text-orange-700 border border-orange-200 hover:bg-orange-100"
                  >
                    <SlidersHorizontal className="w-3 h-3" />
                    <span>Qty</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditItem(enrichForAdmin(row))}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-white text-slate-700 border border-slate-200 hover:bg-slate-100"
                  >
                    <Edit3 className="w-3 h-3" />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setRemoveTarget(row)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-white text-rose-600 border border-rose-200 hover:bg-rose-50"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Remove</span>
                  </button>
                </div>
              )
            : null
        }
      />

      {isAuthenticated && (
        <>
          <AddInventoryModal
            open={showAdd}
            onClose={() => setShowAdd(false)}
            locations={adminLocData?.locations || [location]}
            defaultLocationId={location._id}
            defaultBlockName={location.blockName}
            defaultFloorName={location.floorName}
            onSuccess={reload}
          />
          <QuantityAdjustmentModal
            item={adjustItem}
            onClose={() => setAdjustItem(null)}
            onSuccess={reload}
          />
          <EditInventoryModal
            item={editItem}
            onClose={() => setEditItem(null)}
            onSuccess={reload}
          />
          <ConfirmationDialog
            open={Boolean(removeTarget)}
            title="Remove Item"
            message={`Remove "${removeTarget?.displayName || removeTarget?.stockName}" from ${location.roomName}?`}
            confirmLabel="Yes, Remove"
            loading={removing}
            onConfirm={handleRemoveConfirm}
            onCancel={() => setRemoveTarget(null)}
          />
        </>
      )}
    </div>
  );
}
