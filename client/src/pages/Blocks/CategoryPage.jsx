import { useEffect, useMemo, useState } from 'react';
import { useParams, useSearchParams, Link, useNavigate } from 'react-router-dom';
import {
  ChevronRight,
  Loader2,
  ArrowLeft,
  MapPin,
  Layers,
  ExternalLink,
  Image as ImageIcon,
  Plus,
  Minus,
  Edit3,
  Trash2,
  SlidersHorizontal,
} from 'lucide-react';
import { publicApi, adminApi } from '../../services/api';
import { useFetch } from '../../hooks/useFetch';
import { normalizeBlockKey } from '../../utils/swrCache';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import SearchBar from '../../components/SearchBar';
import AddInventoryModal from '../../components/AddInventoryModal';
import EditInventoryModal from '../../components/EditInventoryModal';
import QuantityAdjustmentModal from '../../components/QuantityAdjustmentModal';
import ConfirmationDialog from '../../components/ConfirmationDialog';
import InlineImageButton from '../../components/InlineImageButton';
import { formatNumber, getStatusBadgeClass, slugifyCategory } from '../../utils/formatters';

function formatLocationsSummary(locations = []) {
  if (locations.length === 0) return '—';
  if (locations.length === 1) return locations[0].roomName;
  if (locations.length === 2) return `${locations[0].roomName}, ${locations[1].roomName}`;
  return `${locations[0].roomName}, ${locations[1].roomName} +${locations.length - 2} more`;
}

export default function CategoryPage() {
  const { blockId, categorySlug, itemSlug } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const { addToast } = useToast();

  const floorParam = searchParams.get('floor') || '';
  const scopeParam = searchParams.get('scope') || 'all'; // 'all' | 'staff'
  const [search, setSearch] = useState('');
  const [campusData, setCampusData] = useState(null);
  const [campusLoading, setCampusLoading] = useState(false);

  // Admin inline action states
  const [showAdd, setShowAdd] = useState(false);
  const [editItem, setEditItem] = useState(null);
  const [adjustItem, setAdjustItem] = useState(null);
  const [removeTarget, setRemoveTarget] = useState(null);
  const [removing, setRemoving] = useState(false);
  const [quickBusyId, setQuickBusyId] = useState('');

  const { data, loading, error, reload } = useFetch(
    () => publicApi.getBlockFloors(blockId),
    [blockId],
    { cacheKey: `public:floors:${normalizeBlockKey(blockId)}` }
  );

  const { data: adminLocData, reload: reloadLocs } = useFetch(
    () => (isAuthenticated && showAdd ? adminApi.getLocations() : Promise.resolve({ locations: [] })),
    [isAuthenticated, showAdd]
  );

  const { data: adminInvMeta } = useFetch(
    () =>
      isAuthenticated && showAdd
        ? adminApi.getInventory()
        : Promise.resolve({ stockTypes: [], stockNames: [] }),
    [isAuthenticated, showAdd]
  );

  const activeFloor = useMemo(() => {
    if (!data?.floors?.length) return null;
    return data.floors.find((f) => f.floorName === floorParam) || data.floors[0];
  }, [data, floorParam]);

  const categoryData = useMemo(() => {
    if (!activeFloor) return { domainName: '', items: [], subGroups: [] };
    const source =
      scopeParam === 'staff'
        ? activeFloor.consolidatedStaffItems || []
        : activeFloor.consolidatedItems || [];

    const matching = source.filter(
      (it) => slugifyCategory(it.domainGroup) === categorySlug
    );
    const domainName = matching[0]?.domainGroup || categorySlug;

    const q = search.trim().toLowerCase();
    const filtered = matching.filter((it) => {
      if (!q) return true;
      return [
        it.displayName,
        it.displayType,
        ...(it.locations || []).map((l) => l.roomName),
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });

    const subMap = new Map();
    for (const it of filtered) {
      const subName = it.displayType || 'Other';
      if (!subMap.has(subName)) {
        subMap.set(subName, { subName, totalQuantity: 0, items: [] });
      }
      const sg = subMap.get(subName);
      sg.totalQuantity += it.totalQuantity;
      sg.items.push(it);
    }

    const subGroups = Array.from(subMap.values()).sort(
      (a, b) => b.totalQuantity - a.totalQuantity || a.subName.localeCompare(b.subName)
    );

    return {
      domainName,
      items: filtered,
      subGroups,
      totalUnits: filtered.reduce((s, i) => s + i.totalQuantity, 0),
    };
  }, [activeFloor, categorySlug, scopeParam, search]);

  const decodedItemName = itemSlug ? decodeURIComponent(itemSlug) : '';
  const selectedItem = useMemo(() => {
    if (!decodedItemName || !activeFloor) return null;
    const source =
      scopeParam === 'staff'
        ? activeFloor.consolidatedStaffItems || []
        : activeFloor.consolidatedItems || [];
    return (
      source.find(
        (it) =>
          slugifyCategory(it.domainGroup) === categorySlug &&
          it.displayName.toLowerCase() === decodedItemName.toLowerCase()
      ) || null
    );
  }, [decodedItemName, activeFloor, categorySlug, scopeParam]);

  const refreshCampus = () => {
    if (!selectedItem) return;
    setCampusLoading(true);
    publicApi
      .getItemBreakdown({
        name: selectedItem.displayName,
        type: selectedItem.displayType,
      })
      .then((res) => setCampusData(res))
      .catch(() => setCampusData(null))
      .finally(() => setCampusLoading(false));
  };

  useEffect(() => {
    if (!selectedItem) {
      setCampusData(null);
      return;
    }
    let active = true;
    setCampusLoading(true);
    publicApi
      .getItemBreakdown({
        name: selectedItem.displayName,
        type: selectedItem.displayType,
      })
      .then((res) => {
        if (active) setCampusData(res);
      })
      .catch(() => {
        if (active) setCampusData(null);
      })
      .finally(() => {
        if (active) setCampusLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedItem]);

  const refreshAll = () => {
    reload();
    reloadLocs();
    refreshCampus();
  };

  const handleQuickQty = async (allocationId, mode, itemName) => {
    setQuickBusyId(`${allocationId}-${mode}`);
    try {
      await adminApi.adjustQuantity(allocationId, {
        mode,
        amount: 1,
        reason: `Quick ${mode === 'increase' ? '+1' : '-1'} by admin from ${activeFloor?.floorName}`,
      });
      addToast(`${mode === 'increase' ? 'Added 1' : 'Reduced 1'} ${itemName}.`);
      refreshAll();
    } catch (err) {
      addToast(err.response?.data?.error || 'Could not update quantity', 'error');
    } finally {
      setQuickBusyId('');
    }
  };

  const handleRemoveConfirm = async () => {
    if (!removeTarget) return;
    setRemoving(true);
    try {
      await adminApi.deleteOrArchive(
        removeTarget.allocationId,
        true,
        `Removed by admin from ${removeTarget.roomName}`
      );
      addToast(`Removed ${removeTarget.itemName} from ${removeTarget.roomName}.`);
      setRemoveTarget(null);
      refreshAll();
    } catch (err) {
      addToast(err.response?.data?.error || 'Failed to remove item', 'error');
    } finally {
      setRemoving(false);
    }
  };

  const buildEditPayload = (itemRow, locRow) => ({
    allocationId: locRow.allocationId,
    domainGroup: itemRow.domainGroup,
    stockType: itemRow.displayType,
    stockName: itemRow.displayName,
    specification: locRow.specification || itemRow.specifications?.[0] || '',
    condition: locRow.condition || 'Good',
    remarks: '',
    imageUrl: itemRow.imageUrl || '',
    blockName: data?.blockName,
    floorName: activeFloor?.floorName,
    roomName: locRow.roomName,
    quantity: locRow.quantity,
  });

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24 text-slate-500 gap-2">
        <Loader2 className="w-5 h-5 animate-spin text-orange-600" />
        <span>Loading category...</span>
      </div>
    );
  }

  if (error || !data || !activeFloor) {
    return (
      <div className="bg-rose-50 border border-rose-200 text-rose-700 p-4 rounded-xl text-sm">
        {error || 'Category not found.'}
      </div>
    );
  }

  const floorQuery = `?floor=${encodeURIComponent(activeFloor.floorName)}${
    scopeParam === 'staff' ? '&scope=staff' : ''
  }`;
  const backToBlockUrl = `/blocks/${blockId}?floor=${encodeURIComponent(activeFloor.floorName)}`;
  const backToCategoryUrl = `/blocks/${blockId}/category/${categorySlug}${floorQuery}`;

  // LEVEL 3: Item Inventory View
  if (itemSlug) {
    if (!selectedItem) {
      return (
        <div className="space-y-4">
          <Link
            to={backToCategoryUrl}
            className="inline-flex items-center gap-1.5 text-sm text-orange-600 hover:underline"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to {categoryData.domainName}</span>
          </Link>
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-600">
            Item &ldquo;{decodedItemName}&rdquo; was not found on {activeFloor.floorName}.
          </div>
        </div>
      );
    }

    const floorLocations = selectedItem.locations || [];

    return (
      <div className="space-y-5">
        <nav className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
          <Link to="/" className="hover:text-orange-600">
            Dashboard
          </Link>
          <ChevronRight className="w-3.5 h-3.5" />
          <Link to={backToBlockUrl} className="hover:text-orange-600">
            {data.blockName} · {activeFloor.floorName}
          </Link>
          <ChevronRight className="w-3.5 h-3.5" />
          <Link to={backToCategoryUrl} className="hover:text-orange-600">
            {categoryData.domainName}
          </Link>
          <ChevronRight className="w-3.5 h-3.5" />
          <span className="font-medium text-slate-800">{selectedItem.displayName}</span>
        </nav>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-xl border border-slate-200 bg-white flex items-center justify-center overflow-hidden shrink-0 shadow-sm">
              {campusData?.imageUrl || selectedItem.imageUrl ? (
                <img
                  src={campusData?.imageUrl || selectedItem.imageUrl}
                  alt={selectedItem.displayName}
                  className="w-full h-full object-cover"
                />
              ) : (
                <ImageIcon className="w-6 h-6 text-slate-300" />
              )}
            </div>
            <div>
              <Link
                to={backToCategoryUrl}
                className="inline-flex items-center gap-1 text-xs font-medium text-orange-600 hover:underline mb-1"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to {categoryData.domainName} Types</span>
              </Link>
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-2xl font-bold text-slate-900">{selectedItem.displayName}</h1>
                <InlineImageButton
                  label={selectedItem.displayName}
                  hasImage={Boolean(campusData?.imageUrl || selectedItem.imageUrl)}
                  onSuccess={() => {
                    reload();
                    publicApi
                      .getItemBreakdown({
                        name: selectedItem.displayName,
                        type: selectedItem.displayType,
                      })
                      .then(setCampusData)
                      .catch(() => {});
                  }}
                />
              </div>
              <p className="text-sm text-slate-500">
                {selectedItem.displayType} · {data.blockName} ({activeFloor.floorName})
              </p>
            </div>
          </div>

          {isAuthenticated && (
            <button
              type="button"
              onClick={() => setShowAdd(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium text-white bg-orange-600 hover:bg-orange-700 self-start"
            >
              <Plus className="w-4 h-4" />
              <span>Add More to {activeFloor.floorName}</span>
            </button>
          )}
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-4 rounded-xl bg-orange-50/70 border border-orange-100">
            <div className="text-xs text-orange-700 font-medium">On {activeFloor.floorName}</div>
            <div className="mt-1 text-2xl font-bold text-orange-900">
              {formatNumber(selectedItem.totalQuantity)}
            </div>
          </div>
          <div className="p-4 rounded-xl bg-white border border-slate-200">
            <div className="text-xs text-slate-500 font-medium">Campus Total</div>
            <div className="mt-1 text-2xl font-bold text-slate-900">
              {campusLoading
                ? '—'
                : formatNumber(campusData?.totalUnits ?? selectedItem.totalQuantity)}
            </div>
          </div>
          <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-100">
            <div className="text-xs text-emerald-700 font-medium">Available</div>
            <div className="mt-1 text-2xl font-bold text-emerald-800">
              {campusLoading ? '—' : formatNumber(campusData?.availableUnits ?? 0)}
            </div>
          </div>
          <div className="p-4 rounded-xl bg-rose-50/70 border border-rose-100">
            <div className="text-xs text-rose-700 font-medium">Damaged</div>
            <div className="mt-1 text-2xl font-bold text-rose-700">
              {campusLoading ? '—' : formatNumber(campusData?.damagedUnits ?? 0)}
            </div>
          </div>
        </div>

        {(campusData?.specifications?.length > 0 || selectedItem.specifications?.length > 0) && (
          <div className="p-4 rounded-xl bg-white border border-slate-200">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
              Specifications
            </div>
            <ul className="text-sm text-slate-700 space-y-1">
              {(campusData?.specifications || selectedItem.specifications).map((spec, i) => (
                <li key={i} className="whitespace-pre-line">
                  • {spec}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Room-by-Room Inventory on Current Floor (with simple inline Admin buttons!) */}
        <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
          <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center gap-2">
            <Layers className="w-4 h-4 text-orange-600" />
            <h2 className="text-sm font-semibold text-slate-900">
              Inventory on {data.blockName} · {activeFloor.floorName}
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/60 text-xs font-semibold uppercase text-slate-500">
                  <th className="py-3 px-5">Room / Location</th>
                  <th className="py-3 px-5">Section</th>
                  <th className="py-3 px-5 text-right">Quantity</th>
                  <th className="py-3 px-5">Condition</th>
                  {isAuthenticated && <th className="py-3 px-5 text-right">Easy Edit</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {floorLocations.map((loc, idx) => (
                  <tr key={`${loc.locationId}-${idx}`} className="hover:bg-slate-50/70">
                    <td className="py-3 px-5 font-medium">
                      <Link
                        to={`/locations/${loc.locationId}`}
                        className="inline-flex items-center gap-1.5 text-orange-600 hover:underline"
                      >
                        <span>{loc.roomName}</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </Link>
                    </td>
                    <td className="py-3 px-5 text-slate-600">{loc.inventorySection}</td>
                    <td className="py-3 px-5 text-right font-bold text-slate-900">
                      {formatNumber(loc.quantity)}
                    </td>
                    <td className="py-3 px-5">
                      <span
                        className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium border ${getStatusBadgeClass(
                          loc.status,
                          loc.condition
                        )}`}
                      >
                        {loc.condition || loc.status || 'Good'}
                      </span>
                    </td>
                    {isAuthenticated && (
                      <td className="py-3 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={loc.quantity <= 0 || quickBusyId === `${loc.allocationId}-decrease`}
                            onClick={() =>
                              handleQuickQty(loc.allocationId, 'decrease', selectedItem.displayName)
                            }
                            className="inline-flex items-center gap-0.5 px-2 py-1 rounded-md text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 disabled:opacity-40"
                            title="Reduce by 1"
                          >
                            <Minus className="w-3 h-3" />
                            <span>1</span>
                          </button>
                          <button
                            type="button"
                            disabled={quickBusyId === `${loc.allocationId}-increase`}
                            onClick={() =>
                              handleQuickQty(loc.allocationId, 'increase', selectedItem.displayName)
                            }
                            className="inline-flex items-center gap-0.5 px-2 py-1 rounded-md text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100"
                            title="Increase by 1"
                          >
                            <Plus className="w-3 h-3" />
                            <span>1</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setAdjustItem(buildEditPayload(selectedItem, loc))}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-orange-50 text-orange-700 border border-orange-200 hover:bg-orange-100"
                          >
                            <SlidersHorizontal className="w-3 h-3" />
                            <span>Qty</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditItem(buildEditPayload(selectedItem, loc))}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-white text-slate-700 border border-slate-200 hover:bg-slate-100"
                          >
                            <Edit3 className="w-3 h-3" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setRemoveTarget({
                                allocationId: loc.allocationId,
                                itemName: selectedItem.displayName,
                                roomName: loc.roomName,
                              })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-white text-rose-600 border border-rose-200 hover:bg-rose-50"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Remove</span>
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* All Locations Across Campus */}
        <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
          <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center gap-2">
            <MapPin className="w-4 h-4 text-orange-600" />
            <h2 className="text-sm font-semibold text-slate-900">
              All Campus Locations for {selectedItem.displayName}
            </h2>
          </div>
          {campusLoading ? (
            <div className="py-8 flex items-center justify-center gap-2 text-xs text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin text-orange-600" />
              <span>Loading campus breakdown...</span>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/60 text-xs font-semibold uppercase text-slate-500">
                    <th className="py-3 px-5">Block & Floor</th>
                    <th className="py-3 px-5">Room / Location</th>
                    <th className="py-3 px-5 text-right">Quantity</th>
                    <th className="py-3 px-5">Condition</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(campusData?.locations || []).map((loc, idx) => (
                    <tr key={`${loc.allocationId}-${idx}`} className="hover:bg-slate-50/70">
                      <td className="py-3 px-5 text-slate-600">
                        <span className="font-medium text-slate-900">{loc.blockName}</span> ·{' '}
                        {loc.floorName}
                      </td>
                      <td className="py-3 px-5 font-medium">
                        {loc.locationId ? (
                          <Link
                            to={`/locations/${loc.locationId}`}
                            className="text-orange-600 hover:underline"
                          >
                            {loc.roomName}
                          </Link>
                        ) : (
                          loc.roomName
                        )}
                      </td>
                      <td className="py-3 px-5 text-right font-bold text-slate-900">
                        {formatNumber(loc.quantity)}
                      </td>
                      <td className="py-3 px-5">
                        <span
                          className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium border ${getStatusBadgeClass(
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

        {isAuthenticated && (
          <>
            <AddInventoryModal
              open={showAdd}
              onClose={() => setShowAdd(false)}
              locations={adminLocData?.locations || []}
              stockTypes={adminInvMeta?.stockTypes || []}
              stockNames={adminInvMeta?.stockNames || []}
              defaultBlockName={data.blockName}
              defaultFloorName={activeFloor.floorName}
              defaultDomainGroup={categoryData.domainName}
              onSuccess={refreshAll}
            />
            <EditInventoryModal
              item={editItem}
              onClose={() => setEditItem(null)}
              onSuccess={refreshAll}
            />
            <QuantityAdjustmentModal
              item={adjustItem}
              onClose={() => setAdjustItem(null)}
              onSuccess={refreshAll}
            />
            <ConfirmationDialog
              open={Boolean(removeTarget)}
              title="Remove Item"
              message={`Remove "${removeTarget?.itemName}" from ${removeTarget?.roomName}?`}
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

  // LEVEL 2: Category Types Page
  const hasMultipleSubGroups = categoryData.subGroups.length > 1;

  return (
    <div className="space-y-5">
      <nav className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
        <Link to="/" className="hover:text-orange-600">
          Dashboard
        </Link>
        <ChevronRight className="w-3.5 h-3.5" />
        <Link to={backToBlockUrl} className="hover:text-orange-600">
          {data.blockName} · {activeFloor.floorName}
        </Link>
        <ChevronRight className="w-3.5 h-3.5" />
        <span className="font-medium text-slate-800">{categoryData.domainName}</span>
      </nav>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <Link
            to={backToBlockUrl}
            className="inline-flex items-center gap-1 text-xs font-medium text-orange-600 hover:underline mb-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to {activeFloor.floorName} Categories</span>
          </Link>
          <h1 className="text-2xl font-bold text-slate-900">{categoryData.domainName}</h1>
          <p className="text-sm text-slate-500">
            {data.blockName} · {activeFloor.floorName} —{' '}
            {isAuthenticated
              ? 'Add new items, edit details, adjust counts, or remove items right here.'
              : 'Select a type to view its room inventory.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="w-56">
            <SearchBar
              value={search}
              onChange={setSearch}
              placeholder={`Search in ${categoryData.domainName}...`}
            />
          </div>
          <div className="px-3.5 py-2 rounded-lg bg-white border border-slate-200 text-sm font-semibold text-slate-800 whitespace-nowrap">
            Total: <span className="text-orange-600">{formatNumber(categoryData.totalUnits)}</span>
          </div>
          {isAuthenticated && (
            <button
              type="button"
              onClick={() => setShowAdd(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium text-white bg-orange-600 hover:bg-orange-700 shadow-sm"
            >
              <Plus className="w-4 h-4" />
              <span>Add Item</span>
            </button>
          )}
        </div>
      </div>

      {categoryData.items.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl py-12 text-center text-sm text-slate-500">
          No items found in {categoryData.domainName} on {activeFloor.floorName}.
        </div>
      ) : (
        <div className="space-y-4">
          {categoryData.subGroups.map((sg) => (
            <div
              key={sg.subName}
              className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden"
            >
              {hasMultipleSubGroups && (
                <div className="px-5 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-orange-700">
                    {sg.subName}
                  </span>
                  <span className="text-xs font-bold text-slate-600">
                    {formatNumber(sg.totalQuantity)} units
                  </span>
                </div>
              )}

              <div className="divide-y divide-slate-100">
                {sg.items.map((item) => {
                  const hasDmg = item.damagedQuantity > 0;
                  const hasAvail = item.availableQuantity > 0;
                  const singleLoc = item.locations?.length === 1 ? item.locations[0] : null;
                  const firstLoc = item.locations?.[0] || null;

                  return (
                    <div
                      key={item.key}
                      onClick={() =>
                        navigate(
                          `/blocks/${blockId}/category/${categorySlug}/${encodeURIComponent(
                            item.displayName
                          )}${floorQuery}`
                        )
                      }
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          navigate(
                            `/blocks/${blockId}/category/${categorySlug}/${encodeURIComponent(
                              item.displayName
                            )}${floorQuery}`
                          );
                        }
                      }}
                      className="w-full px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-left hover:bg-orange-50/40 transition-colors group cursor-pointer"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div className="w-12 h-12 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-center overflow-hidden shrink-0">
                          {item.imageUrl ? (
                            <img
                              src={item.imageUrl}
                              alt={item.displayName}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <ImageIcon className="w-5 h-5 text-slate-300" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="text-base font-semibold text-slate-900 group-hover:text-orange-700">
                            {item.displayName}
                          </div>
                          <div className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
                            <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span className="truncate">{formatLocationsSummary(item.locations)}</span>
                          </div>
                        </div>
                      </div>

                      <div
                        className="flex flex-wrap items-center gap-2 shrink-0 self-end sm:self-center"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {hasAvail && (
                          <span
                            className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium border ${getStatusBadgeClass(
                              'Available'
                            )}`}
                          >
                            {item.availableQuantity} Avail
                          </span>
                        )}
                        {hasDmg && (
                          <span
                            className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium border ${getStatusBadgeClass(
                              'Damaged'
                            )}`}
                          >
                            {item.damagedQuantity} Damaged
                          </span>
                        )}

                        {isAuthenticated && singleLoc && (
                          <>
                            <button
                              type="button"
                              disabled={
                                singleLoc.quantity <= 0 ||
                                quickBusyId === `${singleLoc.allocationId}-decrease`
                              }
                              onClick={() =>
                                handleQuickQty(
                                  singleLoc.allocationId,
                                  'decrease',
                                  item.displayName
                                )
                              }
                              className="inline-flex items-center gap-0.5 px-2 py-1 rounded-md text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 disabled:opacity-40"
                              title="Reduce by 1"
                            >
                              <Minus className="w-3 h-3" />
                              <span>1</span>
                            </button>
                            <button
                              type="button"
                              disabled={quickBusyId === `${singleLoc.allocationId}-increase`}
                              onClick={() =>
                                handleQuickQty(
                                  singleLoc.allocationId,
                                  'increase',
                                  item.displayName
                                )
                              }
                              className="inline-flex items-center gap-0.5 px-2 py-1 rounded-md text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100"
                              title="Add 1"
                            >
                              <Plus className="w-3 h-3" />
                              <span>1</span>
                            </button>
                          </>
                        )}

                        {isAuthenticated && firstLoc && (
                          <button
                            type="button"
                            onClick={() =>
                              setAdjustItem({
                                displayName: item.displayName,
                                blockName: data.blockName,
                                floorName: activeFloor.floorName,
                                locations: item.locations,
                              })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-orange-50 text-orange-700 border border-orange-200 hover:bg-orange-100"
                          >
                            <SlidersHorizontal className="w-3 h-3" />
                            <span>Add / Reduce</span>
                          </button>
                        )}

                        {isAuthenticated && firstLoc && (
                          <button
                            type="button"
                            onClick={() => setEditItem(buildEditPayload(item, firstLoc))}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-white text-slate-700 border border-slate-200 hover:bg-slate-100"
                          >
                            <Edit3 className="w-3 h-3" />
                            <span>Edit</span>
                          </button>
                        )}

                        {isAuthenticated && (
                          <InlineImageButton
                            label={item.displayName}
                            hasImage={Boolean(item.imageUrl)}
                            compact
                            onSuccess={reload}
                          />
                        )}

                        {isAuthenticated && singleLoc && (
                          <button
                            type="button"
                            onClick={() =>
                              setRemoveTarget({
                                allocationId: singleLoc.allocationId,
                                itemName: item.displayName,
                                roomName: singleLoc.roomName,
                              })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-white text-rose-600 border border-rose-200 hover:bg-rose-50"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Remove</span>
                          </button>
                        )}

                        <span className="inline-flex items-center justify-center min-w-[2.75rem] px-3 py-1 rounded-lg bg-slate-100 text-sm font-bold text-slate-900">
                          {formatNumber(item.totalQuantity)}
                        </span>
                        <ChevronRight
                          onClick={() =>
                            navigate(
                              `/blocks/${blockId}/category/${categorySlug}/${encodeURIComponent(
                                item.displayName
                              )}${floorQuery}`
                            )
                          }
                          className="w-4 h-4 text-slate-400 group-hover:text-orange-600"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {isAuthenticated && (
        <>
          <AddInventoryModal
            open={showAdd}
            onClose={() => setShowAdd(false)}
            locations={adminLocData?.locations || []}
            stockTypes={adminInvMeta?.stockTypes || []}
            stockNames={adminInvMeta?.stockNames || []}
            defaultBlockName={data.blockName}
            defaultFloorName={activeFloor.floorName}
            defaultDomainGroup={categoryData.domainName}
            onSuccess={refreshAll}
          />
          <EditInventoryModal
            item={editItem}
            onClose={() => setEditItem(null)}
            onSuccess={refreshAll}
          />
          <QuantityAdjustmentModal
            item={adjustItem}
            onClose={() => setAdjustItem(null)}
            onSuccess={refreshAll}
          />
          <ConfirmationDialog
            open={Boolean(removeTarget)}
            title="Remove Item"
            message={`Remove "${removeTarget?.itemName}" from ${removeTarget?.roomName}?`}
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
