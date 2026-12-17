import { useMemo, useState } from 'react';
import { useParams, useSearchParams, Link, useNavigate, useLocation } from 'react-router-dom';
import {
  ChevronRight,
  Loader2,
  ArrowLeft,
  DoorOpen,
  Image as ImageIcon,
  Edit3,
} from 'lucide-react';
import { publicApi } from '../../services/api';
import { useFetch } from '../../hooks/useFetch';
import { useAuth } from '../../context/AuthContext';
import { normalizeBlockKey } from '../../utils/swrCache';
import SearchBar from '../../components/SearchBar';
import InlineImageButton from '../../components/InlineImageButton';
import { formatNumber, getStatusBadgeClass } from '../../utils/formatters';

export default function FloorSectionPage() {
  const { blockId, sectionSlug } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { isAdmin } = useAuth();

  const floorParam = searchParams.get('floor') || '1st Floor';
  const roomParam = searchParams.get('room') || '';
  const [search, setSearch] = useState('');

  const { data, loading, error, reload } = useFetch(
    () => publicApi.getBlockFloors(blockId),
    [blockId],
    { cacheKey: `public:floors:${normalizeBlockKey(blockId)}` }
  );

  const activeFloor = useMemo(() => {
    if (!data?.floors?.length) return null;
    return data.floors.find((f) => f.floorName === floorParam) || data.floors[0];
  }, [data, floorParam]);

  const section = useMemo(() => {
    if (!activeFloor?.sections?.length) return null;
    return activeFloor.sections.find((s) => s.slug === sectionSlug) || null;
  }, [activeFloor, sectionSlug]);

  const isMultiRoom = (section?.rooms?.length || 0) > 1;
  const showingCabinIndex = isMultiRoom && !roomParam;
  const activeRoomId = isMultiRoom
    ? roomParam
    : section?.rooms?.[0]?.locationId
    ? String(section.rooms[0].locationId)
    : '';

  const selectCabin = (roomIdValue) => {
    const next = new URLSearchParams(searchParams);
    next.set('floor', activeFloor?.floorName || floorParam);
    if (roomIdValue) next.set('room', roomIdValue);
    else next.delete('room');
    setSearchParams(next);
  };

  const activeRoom = useMemo(() => {
    if (!section?.rooms?.length) return null;
    if (!activeRoomId || activeRoomId === 'ALL') return null;
    return section.rooms.find((r) => String(r.locationId) === String(activeRoomId)) || null;
  }, [section, activeRoomId]);

  // Group items cleanly by Stock Type (Name Of the Stock)
  const groupedStocks = useMemo(() => {
    if (!section?.items?.length) return [];
    const q = search.trim().toLowerCase();

    const filtered = section.items.filter((it) => {
      if (isMultiRoom && activeRoomId && activeRoomId !== 'ALL') {
        if (String(it.locationId) !== String(activeRoomId)) return false;
      }
      if (!q) return true;
      return [
        it.displayName,
        it.displayType,
        it.displayCategory,
        it.subCategory,
        it.specification,
        it.roomName,
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });

    const map = new Map();
    for (const row of filtered) {
      const groupName = row.displayType || 'Other';
      if (!map.has(groupName)) {
        map.set(groupName, { groupName, totalQuantity: 0, items: [] });
      }
      const g = map.get(groupName);
      g.totalQuantity += row.quantity;
      g.items.push(row);
    }

    return Array.from(map.values()).sort(
      (a, b) => b.totalQuantity - a.totalQuantity || a.groupName.localeCompare(b.groupName)
    );
  }, [section, isMultiRoom, activeRoomId, search]);

  const returnToParam = encodeURIComponent(location.pathname + location.search);
  const openSectionEditPortal = (roomId = '') => {
    navigate(
      `/admin/edit-section?block=${encodeURIComponent(blockId)}&floor=${encodeURIComponent(
        activeFloor?.floorName || floorParam
      )}&section=${encodeURIComponent(sectionSlug)}${
        roomId ? `&locationId=${encodeURIComponent(roomId)}` : ''
      }&returnTo=${returnToParam}`
    );
  };
  const openItemEditPortal = (allocationId) => {
    navigate(`/admin/edit/${allocationId}?returnTo=${returnToParam}`);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24 text-slate-500 gap-2">
        <Loader2 className="w-5 h-5 animate-spin text-orange-600" />
        <span>Loading inventory...</span>
      </div>
    );
  }

  if (error || !data || !activeFloor || !section) {
    return (
      <div className="bg-rose-50 border border-rose-200 text-rose-700 p-4 rounded-xl text-sm">
        {error || 'Section not found.'}
      </div>
    );
  }

  const backToFloorUrl = `/blocks/${blockId}?floor=${encodeURIComponent(activeFloor.floorName)}`;
  const staffIndexUrl = `/blocks/${blockId}/section/${sectionSlug}?floor=${encodeURIComponent(
    activeFloor.floorName
  )}`;
  const displayedTotal = showingCabinIndex
    ? section.totalUnits
    : groupedStocks.reduce((s, g) => s + g.totalQuantity, 0);

  return (
    <div className="space-y-5">
      <nav className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
        <Link to="/" className="hover:text-orange-600">
          Dashboard
        </Link>
        <ChevronRight className="w-3.5 h-3.5" />
        <Link to={backToFloorUrl} className="hover:text-orange-600">
          {data.blockName} · {activeFloor.floorName}
        </Link>
        <ChevronRight className="w-3.5 h-3.5" />
        {isMultiRoom && !showingCabinIndex ? (
          <Link to={staffIndexUrl} className="hover:text-orange-600">
            {section.sectionName}
          </Link>
        ) : (
          <span className="font-medium text-slate-800">{section.sectionName}</span>
        )}
        {isMultiRoom && !showingCabinIndex && (
          <>
            <ChevronRight className="w-3.5 h-3.5" />
            <span className="font-medium text-orange-600">
              {activeRoom ? activeRoom.roomName : `All ${section.rooms.length} Cabins`}
            </span>
          </>
        )}
      </nav>

      {/* Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <Link
            to={isMultiRoom && !showingCabinIndex ? staffIndexUrl : backToFloorUrl}
            className="inline-flex items-center gap-1 text-xs font-medium text-orange-600 hover:underline mb-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>
              {isMultiRoom && !showingCabinIndex
                ? `Back to ${section.sectionName} (${section.rooms.length} Cabins)`
                : `Back to ${activeFloor.floorName}`}
            </span>
          </Link>
          <h1 className="text-2xl font-bold text-slate-900">
            {activeRoom
              ? activeRoom.roomName
              : isMultiRoom && roomParam === 'ALL'
              ? `${section.sectionName} — All ${section.rooms.length} Cabins`
              : section.sectionName}
          </h1>
          <p className="text-sm text-slate-500">
            {data.blockName} · {activeFloor.floorName}
            {activeRoom
              ? ` · ${section.sectionName}`
              : isMultiRoom
              ? ` · ${section.rooms.length} cabins`
              : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isMultiRoom && !showingCabinIndex && (
            <select
              aria-label="Switch Staff Cabin"
              value={activeRoomId}
              onChange={(e) => selectCabin(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-orange-500"
            >
              {section.rooms.map((rm) => (
                <option key={rm.locationId} value={String(rm.locationId)}>
                  {rm.roomName} ({formatNumber(rm.totalUnits)})
                </option>
              ))}
              <option value="ALL">
                All {section.rooms.length} Cabins ({formatNumber(section.totalUnits)})
              </option>
            </select>
          )}
          {!showingCabinIndex && (
            <div className="w-56">
              <SearchBar
                value={search}
                onChange={setSearch}
                placeholder={`Search in ${activeRoom ? activeRoom.roomName : section.sectionName}...`}
              />
            </div>
          )}
          <div className="px-3.5 py-2 rounded-lg bg-white border border-slate-200 text-sm font-semibold text-slate-800 whitespace-nowrap">
            Total: <span className="text-orange-600">{formatNumber(displayedTotal)}</span>
          </div>
          {isAdmin && (
            <button
              type="button"
              onClick={() => openSectionEditPortal(activeRoom ? activeRoom.locationId : '')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold text-white bg-orange-600 hover:bg-orange-700 shadow-sm"
            >
              <Edit3 className="w-4 h-4" />
              <span>Edit</span>
            </button>
          )}
        </div>
      </div>

      {/* Vertical 7 Staff Cabins List when inside Staff overview (no cabin picked yet) */}
      {showingCabinIndex ? (
        <div className="bg-white border border-slate-200 rounded-xl shadow-sm divide-y divide-slate-100 overflow-hidden">
          {section.rooms.map((rm) => (
            <div
              key={rm.locationId}
              className="w-full px-5 py-4 flex items-center justify-between gap-4 hover:bg-orange-50/40 transition-colors"
            >
              <Link
                to={`${staffIndexUrl}&room=${rm.locationId}`}
                className="flex-1 flex items-center gap-3.5 min-w-0 group"
              >
                <div className="w-10 h-10 rounded-lg bg-orange-50 text-orange-700 border border-orange-100 flex items-center justify-center shrink-0">
                  <DoorOpen className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-base font-bold text-slate-900 group-hover:text-orange-700">
                    {rm.roomName}
                  </div>
                  <div className="text-xs text-slate-500">Click to view cabin inventory</div>
                </div>
              </Link>
              <div className="flex items-center gap-2.5 shrink-0">
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => openSectionEditPortal(rm.locationId)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold text-orange-700 bg-orange-50 border border-orange-200 hover:bg-orange-100"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Edit</span>
                  </button>
                )}
                <span className="inline-flex items-center justify-center min-w-[3rem] px-3 py-1 rounded-lg bg-slate-100 text-sm font-bold text-slate-900">
                  {formatNumber(rm.totalUnits)}
                </span>
                <Link
                  to={`${staffIndexUrl}&room=${rm.locationId}`}
                  aria-label={`Open ${rm.roomName}`}
                  className="text-slate-400 hover:text-orange-600"
                >
                  <ChevronRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
          ))}
          <Link
            to={`${staffIndexUrl}&room=ALL`}
            className="w-full px-5 py-3.5 flex items-center justify-between gap-4 bg-slate-50/70 hover:bg-orange-50/40 transition-colors group"
          >
            <span className="text-sm font-semibold text-orange-700">
              View All {section.rooms.length} Staff Cabins Together
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <span className="inline-flex items-center justify-center px-3 py-1 rounded-lg bg-orange-100 text-sm font-bold text-orange-800">
                {formatNumber(section.totalUnits)}
              </span>
              <ChevronRight className="w-4 h-4 text-orange-600" />
            </div>
          </Link>
        </div>
      ) : groupedStocks.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl py-12 text-center text-sm text-slate-500">
          No inventory items match your filter.
        </div>
      ) : (
        <div className="space-y-3.5">
          {groupedStocks.map((group) => (
            <div
              key={group.groupName}
              className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden"
            >
              <div className="px-5 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-orange-700">
                  {group.groupName}
                </span>
                <span className="text-xs font-bold text-slate-700">
                  {formatNumber(group.totalQuantity)} unit{group.totalQuantity === 1 ? '' : 's'}
                </span>
              </div>

              <div className="divide-y divide-slate-100">
                {group.items.map((row) => {
                  const showCategoryTag =
                    row.displayCategory &&
                    row.displayCategory.toLowerCase() !== row.displayName.toLowerCase();

                  return (
                    <div
                      key={row.allocationId}
                      className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-center overflow-hidden shrink-0">
                          {row.imageUrl ? (
                            <img
                              src={row.imageUrl}
                              alt={row.displayName}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <ImageIcon className="w-4 h-4 text-slate-300" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-sm text-slate-900">
                              {row.displayName}
                            </span>
                            {showCategoryTag && (
                              <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-orange-50 text-orange-700 border border-orange-100">
                                {row.displayCategory}
                              </span>
                            )}
                            {activeRoomId === 'ALL' && (
                              <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                                {row.roomName}
                              </span>
                            )}
                          </div>
                          {row.specification && (
                            <div className="text-xs text-slate-500 mt-0.5 whitespace-pre-line">
                              {row.specification}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0 self-end sm:self-center">
                        <span
                          className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium border ${getStatusBadgeClass(
                            row.status,
                            row.condition
                          )}`}
                        >
                          {row.condition || 'Good'}
                        </span>

                        {isAdmin && (
                          <>
                            <InlineImageButton
                              label={row.displayName}
                              hasImage={Boolean(row.imageUrl)}
                              compact
                              onSuccess={reload}
                            />
                            <button
                              type="button"
                              onClick={() => openItemEditPortal(row.allocationId)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold text-orange-700 bg-orange-50 border border-orange-200 hover:bg-orange-100"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>Edit</span>
                            </button>
                          </>
                        )}

                        <span className="inline-flex items-center justify-center min-w-[2.5rem] px-2.5 py-1 rounded-lg bg-slate-100 text-sm font-bold text-slate-900">
                          {formatNumber(row.quantity)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
