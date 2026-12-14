import { Link } from 'react-router-dom';
import { Layers, DoorOpen } from 'lucide-react';
import { formatNumber } from '../utils/formatters';

export default function FloorCards({ blockName, floors = [] }) {
  const blockSlug = blockName.toLowerCase().replace(/\s+/g, '-');

  return (
    <div className="space-y-6">
      {floors.map((floor) => (
        <div
          key={floor.floorName}
          className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden"
        >
          <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Layers className="w-5 h-5 text-indigo-600" />
              <h2 className="text-base font-semibold text-slate-900">
                {blockName} — {floor.floorName}
              </h2>
            </div>
            <div className="flex items-center gap-4 text-sm">
              <span className="font-semibold text-slate-800">
                Total: {formatNumber(floor.totalUnits)}
              </span>
              {floor.availableUnits > 0 && (
                <span className="text-emerald-700 font-medium">
                  Available: {formatNumber(floor.availableUnits)}
                </span>
              )}
              {floor.damagedUnits > 0 && (
                <span className="text-rose-600 font-medium">
                  Damaged: {formatNumber(floor.damagedUnits)}
                </span>
              )}
            </div>
          </div>

          <div className="p-5 space-y-5">
            {floor.sections.map((sec) => (
              <div key={sec.sectionName}>
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    {sec.sectionName} Inventory
                  </h3>
                  <span className="text-xs font-medium text-slate-500">
                    {formatNumber(sec.totalUnits)} units
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                  {sec.rooms.map((room) => (
                    <Link
                      key={room.locationId}
                      to={`/locations/${room.locationId}`}
                      state={{ blockSlug }}
                      className="group flex flex-col justify-between p-4 rounded-lg border border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/30 transition-all"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <DoorOpen className="w-4 h-4 text-slate-400 group-hover:text-indigo-600 shrink-0" />
                          <span className="font-medium text-sm text-slate-900 group-hover:text-indigo-700">
                            {room.roomName}
                          </span>
                        </div>
                      </div>
                      <div className="mt-3 flex items-baseline justify-between">
                        <span className="text-2xl font-bold text-slate-900">
                          {formatNumber(room.totalUnits)}
                        </span>
                        <div className="flex gap-2 text-xs">
                          {room.availableUnits > 0 && (
                            <span className="text-emerald-600 font-medium">
                              {room.availableUnits} avail
                            </span>
                          )}
                          {room.damagedUnits > 0 && (
                            <span className="text-rose-600 font-medium">
                              {room.damagedUnits} dmg
                            </span>
                          )}
                        </div>
                      </div>
                    </Link>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
