import { useEffect, useMemo, useState } from 'react';
import {
  useParams,
  useSearchParams,
  useNavigate,
  useLocation,
  Link,
} from 'react-router-dom';
import {
  ArrowLeft,
  Save,
  PlusCircle,
  MinusCircle,
  Plus,
  Minus,
  Edit3,
  Trash2,
  Loader2,
  PackageCheck,
  Search,
} from 'lucide-react';
import { adminApi, publicApi } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import ImagePickerField from '../../components/ImagePickerField';
import AddInventoryModal from '../../components/AddInventoryModal';
import ConfirmationDialog from '../../components/ConfirmationDialog';
import { formatNumber } from '../../utils/formatters';

function ItemEditPortal({ allocationId, returnTo }) {
  const navigate = useNavigate();
  const { addToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [record, setRecord] = useState(null);

  const [stockName, setStockName] = useState('');
  const [stockType, setStockType] = useState('');
  const [category, setCategory] = useState('');
  const [specification, setSpecification] = useState('');
  const [condition, setCondition] = useState('Good');
  const [remarks, setRemarks] = useState('');
  const [imageUrl, setImageUrl] = useState('');

  const [qtyMode, setQtyMode] = useState('none'); // 'none' | 'increase' | 'decrease'
  const [qtyAmount, setQtyAmount] = useState(1);
  const [reason, setReason] = useState('Updated via Edit Portal');
  const [saving, setSaving] = useState(false);

  const [confirmRemove, setConfirmRemove] = useState(false);
  const [removing, setRemoving] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    adminApi
      .getInventoryById(allocationId)
      .then((res) => {
        if (!active) return;
        const rec = res.record;
        setRecord(rec);
        setStockName(rec.stockName || '');
        setStockType(rec.stockType || '');
        setCategory(rec.category || '');
        setSpecification(rec.specification || '');
        setCondition(rec.condition || 'Good');
        setRemarks(rec.remarks || '');
        setImageUrl(rec.imageUrl || '');
        setQtyMode('none');
        setQtyAmount(1);
        setReason('Updated via Edit Portal');
      })
      .catch((err) => {
        if (!active) return;
        setError(err.response?.data?.error || 'Could not load item details.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [allocationId]);

  const currentQty = Number(record?.quantity) || 0;
  const delta = Math.max(0, Number(qtyAmount) || 0);
  const projectedQty =
    qtyMode === 'increase'
      ? currentQty + delta
      : qtyMode === 'decrease'
      ? currentQty - delta
      : currentQty;

  const backUrl =
    returnTo ||
    (record
      ? `/blocks/${record.blockName.toLowerCase().replace(/\s+/g, '-')}?floor=${encodeURIComponent(
          record.floorName
        )}`
      : '/blocks/torii-block?floor=1st%20Floor');

  const handleSave = async (e) => {
    e.preventDefault();
    if (!stockName.trim()) {
      addToast('Item name cannot be empty.', 'error');
      return;
    }
    if (qtyMode !== 'none') {
      if (!Number.isInteger(delta) || delta <= 0) {
        addToast('Quantity change must be at least 1.', 'error');
        return;
      }
      if (projectedQty < 0) {
        addToast('Quantity cannot become negative.', 'error');
        return;
      }
      if (!reason.trim()) {
        addToast('Please enter a reason for the quantity change.', 'error');
        return;
      }
    }

    setSaving(true);
    try {
      await adminApi.updateInventory(allocationId, {
        stockName: stockName.trim(),
        stockType: stockType.trim(),
        category: category.trim(),
        specification: specification.trim(),
        condition: condition.trim(),
        remarks: remarks.trim(),
        imageUrl: imageUrl.trim(),
        reason: reason.trim() || 'Updated item details via Edit Portal',
      });

      if (qtyMode !== 'none' && delta > 0) {
        await adminApi.adjustQuantity(allocationId, {
          mode: qtyMode,
          amount: delta,
          reason: reason.trim() || `Quantity ${qtyMode}d via Edit Portal`,
        });
      }

      addToast('Changes saved successfully.');
      navigate(backUrl);
    } catch (err) {
      addToast(err.response?.data?.error || 'Failed to save changes.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleRemove = async () => {
    setRemoving(true);
    try {
      await adminApi.deleteOrArchive(allocationId, true, 'Removed via Edit Portal');
      addToast(`Removed "${record?.stockName}" from ${record?.roomName}.`);
      navigate(backUrl);
    } catch (err) {
      addToast(err.response?.data?.error || 'Could not remove item.', 'error');
    } finally {
      setRemoving(false);
      setConfirmRemove(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24 text-slate-500 gap-2">
        <Loader2 className="w-5 h-5 animate-spin text-indigo-600" />
        <span>Opening Edit Portal...</span>
      </div>
    );
  }

  if (error || !record) {
    return (
      <div className="bg-rose-50 border border-rose-200 text-rose-700 p-5 rounded-xl space-y-3">
        <div className="text-sm font-medium">{error || 'Item not found.'}</div>
        <Link to={backUrl} className="inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-700 hover:underline">
          <ArrowLeft className="w-4 h-4" />
          <span>Go Back</span>
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <Link
            to={backUrl}
            className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:underline mb-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back without saving</span>
          </Link>
          <h1 className="text-2xl font-bold text-slate-900">Edit Portal</h1>
          <p className="text-sm text-slate-500">
            {record.blockName} · {record.floorName} · {record.inventorySection}
            {record.roomName && record.roomName !== record.inventorySection ? ` · ${record.roomName}` : ''}
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs font-semibold">
          <PackageCheck className="w-4 h-4" />
          <span>Admin Edit Mode</span>
        </span>
      </div>

      <form onSubmit={handleSave} className="space-y-4">
        {/* 1. Modify Name */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4">
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-700">
            1. Modify Name & Stock Details
          </h2>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Item Name (Modify Name) *
            </label>
            <input
              required
              type="text"
              value={stockName}
              onChange={(e) => setStockName(e.target.value)}
              placeholder="Enter item name"
              className="w-full px-3.5 py-2.5 text-sm font-medium border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Stock Type (Main Group)
              </label>
              <input
                required
                type="text"
                value={stockType}
                onChange={(e) => setStockType(e.target.value)}
                className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Category / Sub-type
              </label>
              <input
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="e.g. Plastic Chair, Wireless Mic..."
                className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>
        </div>

        {/* 2. Increase or Decrease Quantity */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-700">
              2. Increase or Decrease Quantity
            </h2>
            <div className="flex items-center gap-2 text-sm">
              <span className="px-3 py-1 rounded-lg bg-slate-100 font-semibold text-slate-800">
                Current: {formatNumber(currentQty)}
              </span>
              {qtyMode !== 'none' && (
                <span
                  className={`px-3 py-1 rounded-lg font-bold ${
                    projectedQty < 0
                      ? 'bg-rose-100 text-rose-800'
                      : qtyMode === 'increase'
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  New Qty: {formatNumber(projectedQty)}
                </span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => setQtyMode('none')}
              className={`py-2.5 px-3 rounded-lg text-sm font-semibold border transition-colors ${
                qtyMode === 'none'
                  ? 'bg-slate-800 text-white border-slate-800'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              Keep Same ({formatNumber(currentQty)})
            </button>
            <button
              type="button"
              onClick={() => {
                setQtyMode('increase');
                if (qtyAmount < 1) setQtyAmount(1);
              }}
              className={`flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-lg text-sm font-semibold border transition-colors ${
                qtyMode === 'increase'
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
              }`}
            >
              <PlusCircle className="w-4 h-4" />
              <span>Increase Quantity (+)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setQtyMode('decrease');
                if (qtyAmount < 1) setQtyAmount(1);
              }}
              className={`flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-lg text-sm font-semibold border transition-colors ${
                qtyMode === 'decrease'
                  ? 'bg-rose-600 text-white border-rose-600'
                  : 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
              }`}
            >
              <MinusCircle className="w-4 h-4" />
              <span>Decrease Quantity (-)</span>
            </button>
          </div>

          {qtyMode !== 'none' && (
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {qtyMode === 'increase' ? 'How many to add?' : 'How many to reduce?'}
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setQtyAmount((v) => Math.max(1, Number(v || 1) - 1))}
                    className="p-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100"
                    aria-label="Step down 1"
                  >
                    <Minus className="w-4 h-4 text-slate-700" />
                  </button>
                  <input
                    type="number"
                    min="1"
                    max={qtyMode === 'decrease' ? Math.max(1, currentQty) : undefined}
                    value={qtyAmount}
                    onChange={(e) => setQtyAmount(Math.max(1, parseInt(e.target.value || '1', 10)))}
                    className="w-24 text-center px-3 py-2 text-sm font-bold border border-slate-300 rounded-lg bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => setQtyAmount((v) => Number(v || 0) + 1)}
                    className="p-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100"
                    aria-label="Step up 1"
                  >
                    <Plus className="w-4 h-4 text-slate-700" />
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Reason *
                </label>
                <input
                  required
                  type="text"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Reason for quantity change"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>
          )}
        </div>

        {/* 3. Condition, Specification, Remarks & Image */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-3.5">
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-700">
            3. Condition, Specifications & Photo
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Condition</label>
              <select
                value={condition}
                onChange={(e) => setCondition(e.target.value)}
                className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="Good">Good</option>
                <option value="Damaged">Damaged</option>
                <option value="Needs Repair">Needs Repair</option>
                <option value="Available">Available</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Specification</label>
              <input
                type="text"
                value={specification}
                onChange={(e) => setSpecification(e.target.value)}
                placeholder="Model / size / wattage"
                className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Remarks</label>
            <input
              type="text"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Optional notes"
              className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>

          <ImagePickerField value={imageUrl} onChange={setImageUrl} label="Item Picture" />
        </div>

        {/* Save / Cancel / Remove */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <button
            type="button"
            onClick={() => setConfirmRemove(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg text-sm font-medium text-rose-600 bg-rose-50 border border-rose-200 hover:bg-rose-100"
          >
            <Trash2 className="w-4 h-4" />
            <span>Remove Item</span>
          </button>

          <div className="flex items-center gap-2.5">
            <Link
              to={backUrl}
              className="px-4 py-2.5 rounded-lg text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 shadow-sm"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Saving...' : 'Save Changes'}</span>
            </button>
          </div>
        </div>
      </form>

      <ConfirmationDialog
        open={confirmRemove}
        title="Remove Item"
        message={`Remove "${record.stockName}" from ${record.roomName}?`}
        confirmLabel="Yes, Remove"
        loading={removing}
        onConfirm={handleRemove}
        onCancel={() => setConfirmRemove(false)}
      />
    </div>
  );
}

function SectionEditPortal({ searchParams }) {
  const location = useLocation();
  const blockSlug = searchParams.get('block') || 'torii-block';
  const floorName = searchParams.get('floor') || '1st Floor';
  const sectionSlug = searchParams.get('section') || '';
  const locationId = searchParams.get('locationId') || '';
  const returnTo = searchParams.get('returnTo') || '';

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [sectionData, setSectionData] = useState(null);
  const [locations, setLocations] = useState([]);
  const [search, setSearch] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);

  const loadData = async () => {
    setLoading(true);
    setError('');
    try {
      const [floorsRes, locRes] = await Promise.all([
        publicApi.getBlockFloors(blockSlug),
        adminApi.getLocations(),
      ]);
      const flr =
        floorsRes.floors.find((f) => f.floorName === floorName) || floorsRes.floors[0];
      const sec = flr?.sections?.find((s) => s.slug === sectionSlug) || null;
      setSectionData({ blockName: floorsRes.blockName, floor: flr, section: sec });
      setLocations(locRes.locations || []);
    } catch (err) {
      setError(err.response?.data?.error || 'Could not load section inventory.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [blockSlug, floorName, sectionSlug, locationId]);

  const activeRoom = useMemo(() => {
    if (!sectionData?.section?.rooms?.length || !locationId) return null;
    return (
      sectionData.section.rooms.find((r) => String(r.locationId) === String(locationId)) || null
    );
  }, [sectionData, locationId]);

  const rows = useMemo(() => {
    if (!sectionData?.section?.items) return [];
    const q = search.trim().toLowerCase();
    return sectionData.section.items.filter((it) => {
      if (locationId && String(it.locationId) !== String(locationId)) return false;
      if (!q) return true;
      return [it.displayName, it.displayType, it.displayCategory, it.roomName, it.specification]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [sectionData, locationId, search]);

  const backUrl =
    returnTo || `/blocks/${blockSlug}?floor=${encodeURIComponent(floorName)}`;
  const currentPortalUrl = encodeURIComponent(location.pathname + location.search);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24 text-slate-500 gap-2">
        <Loader2 className="w-5 h-5 animate-spin text-indigo-600" />
        <span>Loading Edit Portal...</span>
      </div>
    );
  }

  if (error || !sectionData?.section) {
    return (
      <div className="bg-rose-50 border border-rose-200 text-rose-700 p-5 rounded-xl space-y-3">
        <div className="text-sm font-medium">{error || 'Section not found.'}</div>
        <Link to={backUrl} className="inline-flex items-center gap-1 text-sm font-semibold text-indigo-700">
          <ArrowLeft className="w-4 h-4" />
          <span>Go Back</span>
        </Link>
      </div>
    );
  }

  const totalUnits = rows.reduce((s, r) => s + r.quantity, 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <Link
            to={backUrl}
            className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:underline mb-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to {floorName}</span>
          </Link>
          <h1 className="text-2xl font-bold text-slate-900">
            Edit Portal — {activeRoom ? activeRoom.roomName : sectionData.section.sectionName}
          </h1>
          <p className="text-sm text-slate-500">
            {sectionData.blockName} · {floorName} · Click Edit on any item to modify its name or increase/decrease quantity.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter items..."
              className="pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
          <span className="px-3 py-2 rounded-lg bg-white border border-slate-200 text-sm font-semibold text-slate-800">
            Total: <span className="text-indigo-600">{formatNumber(totalUnits)}</span>
          </span>
          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span>Add New Item</span>
          </button>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl shadow-sm divide-y divide-slate-100 overflow-hidden">
        {rows.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-500">No items match your filter.</div>
        ) : (
          rows.map((row) => (
            <div
              key={row.allocationId}
              className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-sm text-slate-900">{row.displayName}</span>
                  <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                    {row.displayType}
                  </span>
                  {row.displayCategory && row.displayCategory !== row.displayName && (
                    <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-indigo-50 text-indigo-700">
                      {row.displayCategory}
                    </span>
                  )}
                  {!activeRoom && row.roomName && (
                    <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-amber-50 text-amber-800">
                      {row.roomName}
                    </span>
                  )}
                </div>
                {row.specification && (
                  <p className="text-xs text-slate-500 mt-0.5">{row.specification}</p>
                )}
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-sm font-bold text-slate-900">
                  Qty: {formatNumber(row.quantity)}
                </span>
                <Link
                  to={`/admin/edit/${row.allocationId}?returnTo=${currentPortalUrl}`}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 shadow-sm"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Edit Name / Qty</span>
                </Link>
              </div>
            </div>
          ))
        )}
      </div>

      <AddInventoryModal
        open={showAddModal}
        onClose={() => setShowAddModal(false)}
        locations={locations}
        defaultLocationId={
          activeRoom?.locationId
            ? String(activeRoom.locationId)
            : sectionData.section.rooms?.[0]?.locationId
            ? String(sectionData.section.rooms[0].locationId)
            : ''
        }
        defaultBlockName={sectionData.blockName}
        defaultFloorName={sectionData.floor?.floorName || floorName}
        onSuccess={loadData}
      />
    </div>
  );
}

export default function EditPortalPage({ mode = 'item' }) {
  const { allocationId } = useParams();
  const [searchParams] = useSearchParams();
  const returnTo = searchParams.get('returnTo') || '';

  if (mode === 'section') {
    return <SectionEditPortal searchParams={searchParams} />;
  }

  return <ItemEditPortal allocationId={allocationId} returnTo={returnTo} />;
}
