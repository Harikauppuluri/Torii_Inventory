import { useState, useEffect, useMemo } from 'react';
import { useParams, useSearchParams, Link, useNavigate, useLocation } from 'react-router-dom';
import {
  ChevronRight,
  ChevronDown,
  Loader2,
  Layers,
  Users,
  DoorOpen,
  Boxes,
  Plus,
  Sun,
  Presentation,
  MapPin,
  Edit3,
  Image as ImageIcon,
} from 'lucide-react';
import { publicApi, adminApi } from '../../services/api';
import { useFetch } from '../../hooks/useFetch';
import { useAuth } from '../../context/AuthContext';
import SearchBar from '../../components/SearchBar';
import GroupedInventoryView from '../../components/GroupedInventoryView';
import AddInventoryModal from '../../components/AddInventoryModal';
import ManageImagesModal from '../../components/ManageImagesModal';
import { formatNumber, slugifyCategory } from '../../utils/formatters';
import { normalizeBlockKey } from '../../utils/swrCache';

export default function BlockOverviewPage() {
  const { blockId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { isAuthenticated } = useAuth();

  // Inline Add & Pictures modal state for Admins
  const [showAddModal, setShowAddModal] = useState(false);
  const [showImagesModal, setShowImagesModal] = useState(false);
  const [quickAddCategory, setQuickAddCategory] = useState('');

  const { data, loading, error, reload } = useFetch(
    () => publicApi.getBlockFloors(blockId),
    [blockId],
    { cacheKey: `public:floors:${normalizeBlockKey(blockId)}` }
  );

  const { data: adminLocData, reload: reloadLocs } = useFetch(
    () =>
      isAuthenticated && showAddModal
        ? adminApi.getLocations()
        : Promise.resolve({ locations: [] }),
    [isAuthenticated, showAddModal]
  );

  const { data: adminInvMeta } = useFetch(
    () =>
      isAuthenticated && showAddModal
        ? adminApi.getInventory()
        : Promise.resolve({ stockTypes: [], stockNames: [] }),
    [isAuthenticated, showAddModal]
  );

  const requestedFloor = searchParams.get('floor') || '';
  const [activeFloorName, setActiveFloorName] = useState(requestedFloor);
  const [activeTab, setActiveTab] = useState('inventory'); // 'inventory' | 'staff' | 'rooms'
  const [selectedRoomId, setSelectedRoomId] = useState('');
  const [expandedSectionSlug, setExpandedSectionSlug] = useState('');
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (!data?.floors?.length) return;
    const match = data.floors.find((f) => f.floorName === requestedFloor);
    setActiveFloorName(match ? match.floorName : data.floors[0].floorName);
    setActiveTab('inventory');
    setSelectedRoomId('');
    setExpandedSectionSlug('');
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
    setExpandedSectionSlug('');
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
        <Loader2 className="w-5 h-5 animate-spin text-orange-600" />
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
        <Link to="/" className="hover:text-orange-600">
          Dashboard
        </Link>
        <ChevronRight className="w-3.5 h-3.5" />
        <span className="font-medium text-slate-800">{data.blockName}</span>
        {activeFloor && (
          <>
            <ChevronRight className="w-3.5 h-3.5" />
            <span className="font-medium text-orange-600">{activeFloor.floorName}</span>
          </>
        )}
      </nav>

      {/* Block Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{data.blockName}</h1>
          <p className="text-sm text-slate-500">
            {isAuthenticated
              ? 'Admin Edit Mode: Add items directly to this floor or open any section/category to edit, adjust, or remove.'
              : activeFloor?.hasFourSectionLayout
              ? 'Select a floor at the top, then open Staff to pick a cabin or open any section to view inventory.'
              : 'Select a floor at the top, then choose a category to view its item types and locations.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center px-4 py-2 rounded-lg bg-white border border-slate-200 text-sm font-semibold text-slate-800">
            Block Total: <span className="ml-1.5 text-orange-600">{formatNumber(totalBlockUnits)}</span>
          </div>
          {isAuthenticated && activeFloor && (
            <>
              <button
                type="button"
                onClick={() => setShowImagesModal(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-sm font-medium text-orange-700 bg-orange-50 border border-orange-200 hover:bg-orange-100"
              >
                <ImageIcon className="w-4 h-4" />
                <span>Manage Pictures</span>
              </button>
              <button
                type="button"
                onClick={() => openAddForFloor('')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium text-white bg-orange-600 hover:bg-orange-700 shadow-sm"
              >
                <Plus className="w-4 h-4" />
                <span>Add to {activeFloor.floorName}</span>
              </button>
            </>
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
                  ? 'bg-orange-600 text-white shadow-sm'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <Layers className={`w-4 h-4 ${isActive ? 'text-orange-200' : 'text-orange-600'}`} />
                <div>
                  <div className="font-semibold text-sm">{floor.floorName}</div>
                  <div className={`text-xs ${isActive ? 'text-orange-100' : 'text-slate-500'}`}>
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
                    ? 'bg-orange-50 text-orange-700 border border-orange-200'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
                }`}
              >
                <Boxes className="w-4 h-4" />
                <span>
                  {activeFloor.hasFourSectionLayout ? 'Sections' : 'Categories'} (
                  {formatNumber(activeFloor.totalUnits)})
                </span>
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
                      ? 'bg-orange-50 text-orange-700 border border-orange-200'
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
                    ? 'bg-orange-50 text-orange-700 border border-orange-200'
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
                              ? 'bg-orange-600 text-white border-orange-600 shadow-sm'
                              : 'bg-slate-50 text-slate-800 border-slate-200 hover:border-orange-300'
                          }`}
                        >
                          <div className="min-w-0 pr-2">
                            <div className="text-sm font-medium truncate">{room.roomName}</div>
                            {room.isStaffCabin && (
                              <span
                                className={`inline-block mt-0.5 text-[10px] font-semibold px-1.5 py-0.2 rounded ${
                                  isSel
                                    ? 'bg-white/20 text-white'
                                    : 'bg-orange-100 text-orange-700'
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
            <div className="px-4 py-2.5 rounded-xl bg-orange-50/70 border border-orange-100 flex items-center justify-between text-xs">
              <span className="font-medium text-orange-900">
                Room Selected: <strong>{selectedRoomObj.roomName}</strong> (
                {formatNumber(selectedRoomObj.totalUnits)} units)
              </span>
              <Link
                to={`/locations/${selectedRoomObj.locationId}`}
                className="font-semibold text-orange-600 hover:underline"
              >
                {isAuthenticated ? 'Edit / Manage this room →' : 'Open full room page →'}
              </Link>
            </div>
          )}

          {/* 4-Section Layout for Torii Block 1st Floor (Staff, Outdoor Inventory, Seminar Hall, Common Passage) */}
          {activeFloor.hasFourSectionLayout && activeTab === 'inventory' ? (
            <div className="bg-white border border-slate-200 rounded-xl shadow-sm divide-y divide-slate-100 overflow-hidden">
              {activeFloor.sections.map((sec) => {
                const iconMap = {
                  Staff: {
                    icon: Users,
                    badge: 'bg-orange-50 text-orange-700 border-orange-100',
                    sub: `${sec.rooms.length} staff cabins — click to choose a cabin`,
                  },
                  'Outdoor Inventory': {
                    icon: Sun,
                    badge: 'bg-amber-50 text-amber-700 border-amber-100',
                    sub: `${sec.items.length} stock entries`,
                  },
                  'Seminar Hall': {
                    icon: Presentation,
                    badge: 'bg-violet-50 text-violet-700 border-violet-100',
                    sub: `${sec.items.length} stock entries`,
                  },
                  'Classroom 206': {
                    icon: Presentation,
                    badge: 'bg-violet-50 text-violet-700 border-violet-100',
                    sub: `${sec.items.length} stock entries`,
                  },
                  '2nd Floor Examination Block': {
                    icon: Presentation,
                    badge: 'bg-orange-50 text-orange-700 border-orange-100',
                    sub: `${sec.items.length} stock entries`,
                  },
                  '3rd Floor Examination Block': {
                    icon: Presentation,
                    badge: 'bg-orange-50 text-orange-700 border-orange-100',
                    sub: `${sec.items.length} stock entries`,
                  },
                  'Common Passage': {
                    icon: MapPin,
                    badge: 'bg-emerald-50 text-emerald-700 border-emerald-100',
                    sub: 'Passage near Staff Cabin 7',
                  },
                };
                const meta = iconMap[sec.sectionName] || {
                  icon: Boxes,
                  badge: 'bg-slate-100 text-slate-700 border-slate-200',
                  sub: `${sec.rooms.length} location(s)`,
                };
                const Icon = meta.icon;
                const hasCabinDropdown = sec.rooms.length > 1;
                const isOpen = expandedSectionSlug === sec.slug;
                const sectionBaseUrl = `/blocks/${blockId}/section/${sec.slug}?floor=${encodeURIComponent(
                  activeFloor.floorName
                )}`;
                const returnToParam = encodeURIComponent(location.pathname + location.search);
                const openEditPortal = (roomId = '') => {
                  navigate(
                    `/admin/edit-section?block=${encodeURIComponent(blockId)}&floor=${encodeURIComponent(
                      activeFloor.floorName
                    )}&section=${encodeURIComponent(sec.slug)}${
                      roomId ? `&locationId=${encodeURIComponent(roomId)}` : ''
                    }&returnTo=${returnToParam}`
                  );
                };

                if (hasCabinDropdown) {
                  return (
                    <div key={sec.slug} className="bg-white">
                      <div
                        className={`w-full px-5 py-4 flex items-center justify-between gap-3 transition-colors ${
                          isOpen ? 'bg-orange-50/50' : 'hover:bg-orange-50/40'
                        }`}
                      >
                        <button
                          type="button"
                          aria-expanded={isOpen}
                          onClick={() => setExpandedSectionSlug(isOpen ? '' : sec.slug)}
                          className="flex-1 flex items-center gap-3.5 min-w-0 text-left group"
                        >
                          <div
                            className={`w-11 h-11 rounded-lg border flex items-center justify-center shrink-0 ${meta.badge}`}
                          >
                            <Icon className="w-5 h-5" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-base font-bold text-slate-900 group-hover:text-orange-700">
                              {sec.sectionName}
                            </div>
                            <div className="text-xs text-slate-500">{meta.sub}</div>
                          </div>
                        </button>

                        <div className="flex items-center gap-2.5 shrink-0">
                          {isAuthenticated && (
                            <button
                              type="button"
                              onClick={() => openEditPortal()}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold text-orange-700 bg-orange-50 border border-orange-200 hover:bg-orange-100"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>Edit</span>
                            </button>
                          )}
                          <span className="inline-flex items-center justify-center min-w-[3rem] px-3 py-1 rounded-lg bg-slate-100 text-sm font-bold text-slate-900">
                            {formatNumber(sec.totalUnits)}
                          </span>
                          <button
                            type="button"
                            aria-label={isOpen ? 'Collapse Staff cabins' : 'Expand Staff cabins'}
                            onClick={() => setExpandedSectionSlug(isOpen ? '' : sec.slug)}
                            className="p-1 text-slate-400 hover:text-orange-600"
                          >
                            {isOpen ? (
                              <ChevronDown className="w-4 h-4 text-orange-600" />
                            ) : (
                              <ChevronRight className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                      </div>

                      {isOpen && (
                        <div className="px-5 pb-4 pt-2 bg-slate-50/80 border-t border-slate-100 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                            <span className="font-semibold uppercase tracking-wider">
                              Select a Cabin ({sec.rooms.length} Cabins)
                            </span>
                            <Link
                              to={`${sectionBaseUrl}&room=ALL`}
                              className="font-semibold text-orange-600 hover:underline"
                            >
                              View all {sec.rooms.length} cabins combined ({formatNumber(sec.totalUnits)}) →
                            </Link>
                          </div>

                          <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-100 overflow-hidden">
                            {sec.rooms.map((rm) => (
                              <div
                                key={rm.locationId}
                                className="w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-orange-50/50 transition-colors"
                              >
                                <Link
                                  to={`${sectionBaseUrl}&room=${rm.locationId}`}
                                  className="flex-1 flex items-center gap-2.5 min-w-0 group"
                                >
                                  <DoorOpen className="w-4 h-4 text-orange-500 shrink-0" />
                                  <span className="text-sm font-semibold text-slate-800 group-hover:text-orange-700">
                                    {rm.roomName}
                                  </span>
                                </Link>
                                <div className="flex items-center gap-2 shrink-0">
                                  {isAuthenticated && (
                                    <button
                                      type="button"
                                      onClick={() => openEditPortal(rm.locationId)}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold text-orange-700 bg-orange-50 border border-orange-200 hover:bg-orange-100"
                                    >
                                      <Edit3 className="w-3 h-3" />
                                      <span>Edit</span>
                                    </button>
                                  )}
                                  <span className="px-2.5 py-0.5 rounded-md bg-slate-100 text-xs font-bold text-slate-800">
                                    {formatNumber(rm.totalUnits)}
                                  </span>
                                  <Link
                                    to={`${sectionBaseUrl}&room=${rm.locationId}`}
                                    aria-label={`Open ${rm.roomName}`}
                                    className="text-slate-400 hover:text-orange-600"
                                  >
                                    <ChevronRight className="w-4 h-4" />
                                  </Link>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                }

                return (
                  <div
                    key={sec.slug}
                    className="w-full px-5 py-4 flex items-center justify-between gap-3 hover:bg-orange-50/40 transition-colors"
                  >
                    <Link to={sectionBaseUrl} className="flex-1 flex items-center gap-3.5 min-w-0 group">
                      <div
                        className={`w-11 h-11 rounded-lg border flex items-center justify-center shrink-0 ${meta.badge}`}
                      >
                        <Icon className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-base font-bold text-slate-900 group-hover:text-orange-700">
                          {sec.sectionName}
                        </div>
                        <div className="text-xs text-slate-500">{meta.sub}</div>
                      </div>
                    </Link>

                    <div className="flex items-center gap-2.5 shrink-0">
                      {sec.damagedUnits > 0 && (
                        <span className="hidden sm:inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium bg-rose-50 text-rose-700 border border-rose-200">
                          {sec.damagedUnits} Damaged
                        </span>
                      )}
                      {isAuthenticated && (
                        <button
                          type="button"
                          onClick={() => openEditPortal()}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold text-orange-700 bg-orange-50 border border-orange-200 hover:bg-orange-100"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                      )}
                      <span className="inline-flex items-center justify-center min-w-[3rem] px-3 py-1 rounded-lg bg-slate-100 text-sm font-bold text-slate-900">
                        {formatNumber(sec.totalUnits)}
                      </span>
                      <Link
                        to={sectionBaseUrl}
                        aria-label={`Open ${sec.sectionName}`}
                        className="text-slate-400 hover:text-orange-600"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            (activeTab !== 'rooms' || selectedRoomId) && (
              <GroupedInventoryView
                rows={consolidatedRows}
                domainOrder={activeFloor.domainGroupOrder}
                categoryImages={data.categoryImages || {}}
                onSelectCategory={handleSelectCategory}
                emptyMessage={`No matching categories found on ${activeFloor.floorName}.`}
              />
            )
          )}
        </div>
      )}

      {isAuthenticated && activeFloor && (
        <>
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
          <ManageImagesModal
            open={showImagesModal}
            onClose={() => setShowImagesModal(false)}
            onSuccess={reload}
          />
        </>
      )}
    </div>
  );
}
