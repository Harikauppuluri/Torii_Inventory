import { useState, useEffect, useMemo } from 'react';
import { useParams, useSearchParams, Link, useNavigate } from 'react-router-dom';
import { ChevronRight, Loader2, Layers, Users, DoorOpen, Boxes, Plus } from 'lucide-react';
import { publicApi, adminApi } from '../../services/api';
import { useFetch } from '../../hooks/useFetch';
import { useAuth } from '../../context/AuthContext';
import SearchBar from '../../components/SearchBar';
import GroupedInventoryView from '../../components/GroupedInventoryView';
import AddInventoryModal from '../../components/AddInventoryModal';
import { formatNumber, slugifyCategory } from '../../utils/formatters';

export default function BlockOverviewPage() {
  const { blockId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();

  const { data, loading, error, reload } = useFetch(
    () => publicApi.getBlockFloors(blockId),
    [blockId]
  );

  const { data: adminLocData, reload: reloadLocs } = useFetch(
    () => (isAuthenticated ? adminApi.getLocations() : Promise.resolve({ locations: [] })),
    [isAuthenticated]
  );

  const { data: adminInvMeta } = useFetch(
    () => (isAuthenticated ? adminApi.getInventory() : Promise.resolve({ stockTypes: [], stockNames: [] })),
    [isAuthenticated]
  );

  const requestedFloor = searchParams.get('floor') || '';
  const [activeFloorName, setActiveFloorName] = useState(requestedFloor);
  const [activeTab, setActiveTab] = useState('inventory'); // 'inventory' | 'staff' | 'rooms'
  const [selectedRoomId, setSelectedRoomId] = useState('');
  const [search, setSearch] = useState('');

  // Inline Add modal state for Admins
  const [showAddModal, setShowAddModal] = useState(false);
  const [quickAddCategory, setQuickAddCategory] = useState('');

  useEffect(() => {
    if (!data?.floors?.length) return;
    const match = data.floors.find((f) => f.floorName === requestedFloor);
    setActiveFloorName(match ? match.floorName : data.floors[0].floorName);
    setActiveTab('inventory');
    setSelectedRoomId('');
    setSearch('');
  }, [data, requestedFloor]);

  const activeFloor = useMemo(() => {
    if (!data?.floors?.length) return null;
    return data.floors.find((f) => f.floorName === activeFloorName) || data.floors[0];
  }, [data, activeFloorName]);

  const selectFloor = (floorName) => {
    setActiveFloorName(floorName);
    setActiveTab('inventory');
    setSelectedRoomId('');
    setSearch('');
    const next = new URLSearchParams(searchParams);
    next.set('floor', floorName);
    setSearchParams(next, { replace: true });
  };

  const consolidatedRows = useMemo(() => {
    if (!activeFloor) return [];

    let sourceRows = [];
    if (activeTab === 'staff') {
      sourceRows = activeFloor.consolidatedStaffItems || [];
    } else if (activeTab === 'rooms' && selectedRoomId) {
      const roomItems = (activeFloor.items || []).filter(
        (it) => String(it.locationId) === String(selectedRoomId)
      );
      const map = new Map();
      for (const r of roomItems) {
        const key = `${r.displayType}||${r.displayName}`;
        if (!map.has(key)) {
          map.set(key, {
            key,
            displayName: r.displayName,
            displayType: r.displayType,
            domainGroup: r.domainGroup,
            imageUrl: r.imageUrl || '',
            totalQuantity: 0,
            issuedQuantity: 0,
            availableQuantity: 0,
            damagedQuantity: 0,
            specifications: [],
            locations: [],
          });
        }
        const entry = map.get(key);
        entry.totalQuantity += r.quantity;
        if (!entry.imageUrl && r.imageUrl) entry.imageUrl = r.imageUrl;
        if (r.status === 'Available') entry.availableQuantity += r.quantity;
        else entry.issuedQuantity += r.quantity;
        if (r.status === 'Damaged' || /damage/i.test(r.condition)) entry.damagedQuantity += r.quantity;
        if (r.specification) entry.specifications.push(r.specification);
        entry.locations.push(r);
      }
      sourceRows = Array.from(map.values());
    } else {
      sourceRows = activeFloor.consolidatedItems || [];
    }

    const q = search.trim().toLowerCase();
    return sourceRows.filter((row) => {
      if (!q) return true;
      const hay = [
        row.displayName,
        row.displayType,
        row.domainGroup,
        ...(row.locations || []).map((l) => l.roomName),
        ...(row.specifications || []),
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [activeFloor, activeTab, selectedRoomId, search]);

  const selectedRoomObj = useMemo(() => {
    if (!activeFloor || !selectedRoomId) return null;
    for (const sec of activeFloor.sections) {
      const found = sec.rooms.find((r) => String(r.locationId) === String(selectedRoomId));
      if (found) return found;
    }
    return null;
  }, [activeFloor, selectedRoomId]);

  const handleSelectCategory = (group) => {
    const floorQuery = `?floor=${encodeURIComponent(activeFloor.floorName)}${
      activeTab === 'staff' ? '&scope=staff' : ''
    }`;
    navigate(`/blocks/${blockId}/category/${slugifyCategory(group.domain)}${floorQuery}`);
  };

  const openAddForFloor = (categoryName = '') => {
    setQuickAddCategory(categoryName);
    setShowAddModal(true);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24 text-slate-500 gap-2">
        <Loader2 className="w-5 h-5 animate-spin text-indigo-600" />
        <span>Loading block inventory...</span>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="bg-rose-50 border border-rose-200 text-rose-700 p-4 rounded-xl text-sm">
        {error || 'Block not found.'}
      </div>
    );
  }

  const totalBlockUnits = data.floors.reduce((s, f) => s + f.totalUnits, 0);
  const hasStaffOnFloor = (activeFloor?.consolidatedStaffItems?.length || 0) > 0;

  return (
    <div className="space-y-5">
      <nav className="flex items-center gap-1.5 text-xs text-slate-500">
        <Link to="/" className="hover:text-indigo-600">
          Dashboard
        </Link>
        <ChevronRight className="w-3.5 h-3.5" />
        <span className="font-medium text-slate-800">{data.blockName}</span>
        {activeFloor && (
          <>
            <ChevronRight className="w-3.5 h-3.5" />
            <span className="font-medium text-indigo-600">{activeFloor.floorName}</span>
          </>
        )}
      </nav>

      {/* Block Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{data.blockName}</h1>
          <p className="text-sm text-slate-500">
            {isAuthenticated
              ? 'Admin Edit Mode: Add items directly to this floor or open any category to edit, adjust, or remove.'
              : 'Select a floor at the top, then choose a category to view its item types and locations.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center px-4 py-2 rounded-lg bg-white border border-slate-200 text-sm font-semibold text-slate-800">
            Block Total: <span className="ml-1.5 text-indigo-600">{formatNumber(totalBlockUnits)}</span>
          </div>
          {isAuthenticated && activeFloor && (
            <button
              type="button"
              onClick={() => openAddForFloor('')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 shadow-sm"
            >
              <Plus className="w-4 h-4" />
              <span>Add to {activeFloor.floorName}</span>
            </button>
          )}
        </div>
      </div>

      {/* Top Floor Tabs */}
      <div className="bg-white border border-slate-200 rounded-xl p-1.5 shadow-sm flex flex-wrap gap-1.5">
        {data.floors.map((floor) => {
          const isActive = activeFloor?.floorName === floor.floorName;
          return (
            <button
              key={floor.floorName}
              type="button"
              onClick={() => selectFloor(floor.floorName)}
              className={`flex-1 min-w-[180px] flex items-center justify-between gap-3 px-4 py-3 rounded-lg text-left transition-all ${
                isActive
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <Layers className={`w-4 h-4 ${isActive ? 'text-indigo-200' : 'text-indigo-600'}`} />
                <div>
                  <div className="font-semibold text-sm">{floor.floorName}</div>
                  <div className={`text-xs ${isActive ? 'text-indigo-100' : 'text-slate-500'}`}>
                    {floor.sections.reduce((c, s) => c + s.rooms.length, 0)} room(s)
                    {floor.staffCabinUnits > 0
                      ? ` · ${formatNumber(floor.staffCabinUnits)} staff cabin units`
                      : ''}
                  </div>
                </div>
              </div>
              <span
                className={`px-2.5 py-1 rounded-md text-sm font-bold ${
                  isActive ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-900'
                }`}
              >
                {formatNumber(floor.totalUnits)}
              </span>
            </button>
          );
        })}
      </div>

      {activeFloor && (
        <div className="space-y-4">
          {/* Sub-tabs & Search */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-200 pb-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('inventory');
                  setSelectedRoomId('');
                }}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium transition-colors ${
                  activeTab === 'inventory'
                    ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
                }`}
              >
                <Boxes className="w-4 h-4" />
                <span>Categories ({formatNumber(activeFloor.totalUnits)})</span>
              </button>

              {hasStaffOnFloor && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('staff');
                    setSelectedRoomId('');
                  }}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium transition-colors ${
                    activeTab === 'staff'
                      ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                      : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <Users className="w-4 h-4" />
                  <span>Staff Cabins ({formatNumber(activeFloor.staffCabinUnits)})</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setActiveTab('rooms')}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium transition-colors ${
                  activeTab === 'rooms'
                    ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
                }`}
              >
                <DoorOpen className="w-4 h-4" />
                <span>Browse by Room</span>
              </button>
            </div>

            <div className="w-full md:w-72">
              <SearchBar
                value={search}
                onChange={setSearch}
                placeholder="Filter categories or items..."
              />
            </div>
          </div>

          {/* Room Picker when "Browse by Room" is active */}
          {activeTab === 'rooms' && (
            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-4">
              {activeFloor.sections.map((sec) => (
                <div key={sec.sectionName}>
                  <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                    {sec.sectionName} Inventory ({formatNumber(sec.totalUnits)} units)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                    {sec.rooms.map((room) => {
                      const isSel = String(selectedRoomId) === String(room.locationId);
                      return (
                        <button
                          key={room.locationId}
                          type="button"
                          onClick={() => setSelectedRoomId(isSel ? '' : room.locationId)}
                          className={`flex items-center justify-between p-3 rounded-lg border text-left transition-all ${
                            isSel
                              ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                              : 'bg-slate-50 text-slate-800 border-slate-200 hover:border-indigo-300'
                          }`}
                        >
                          <div className="min-w-0 pr-2">
                            <div className="text-sm font-medium truncate">{room.roomName}</div>
                            {room.isStaffCabin && (
                              <span
                                className={`inline-block mt-0.5 text-[10px] font-semibold px-1.5 py-0.2 rounded ${
                                  isSel
                                    ? 'bg-white/20 text-white'
                                    : 'bg-indigo-100 text-indigo-700'
                                }`}
                              >
                                Staff Cabin
                              </span>
                            )}
                          </div>
                          <span className="text-base font-bold shrink-0">
                            {formatNumber(room.totalUnits)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}

          {selectedRoomObj && activeTab === 'rooms' && (
            <div className="px-4 py-2.5 rounded-xl bg-indigo-50/70 border border-indigo-100 flex items-center justify-between text-xs">
              <span className="font-medium text-indigo-900">
                Room Selected: <strong>{selectedRoomObj.roomName}</strong> (
                {formatNumber(selectedRoomObj.totalUnits)} units)
              </span>
              <Link
                to={`/locations/${selectedRoomObj.locationId}`}
                className="font-semibold text-indigo-600 hover:underline"
              >
                {isAuthenticated ? 'Edit / Manage this room →' : 'Open full room page →'}
              </Link>
            </div>
          )}

          {/* Vertical Category List (Chairs, Tables, Lights at bottom) */}
          {(activeTab !== 'rooms' || selectedRoomId) && (
            <GroupedInventoryView
              rows={consolidatedRows}
              domainOrder={activeFloor.domainGroupOrder}
              categoryImages={data.categoryImages || {}}
              onSelectCategory={handleSelectCategory}
              emptyMessage={`No matching categories found on ${activeFloor.floorName}.`}
            />
          )}
        </div>
      )}

      {isAuthenticated && activeFloor && (
        <AddInventoryModal
          open={showAddModal}
          onClose={() => setShowAddModal(false)}
          locations={adminLocData?.locations || []}
          stockTypes={adminInvMeta?.stockTypes || activeFloor.stockTypes || []}
          stockNames={adminInvMeta?.stockNames || []}
          defaultBlockName={data.blockName}
          defaultFloorName={activeFloor.floorName}
          defaultDomainGroup={quickAddCategory}
          onSuccess={() => {
            reload();
            reloadLocs();
          }}
        />
      )}
    </div>
  );
}
