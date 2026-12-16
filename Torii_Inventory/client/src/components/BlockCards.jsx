import { Link, useNavigate } from 'react-router-dom';
import { Building2, School, ChevronRight, Layers } from 'lucide-react';
import { formatNumber } from '../utils/formatters';

export default function BlockCards({ blocks = [] }) {
  const navigate = useNavigate();
  const physicalBlocks = blocks.filter(
    (b) => b.blockName === 'Torii Block' || b.blockName === 'Examination Block'
  );

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {physicalBlocks.map((blk) => {
        const isTorii = blk.blockName === 'Torii Block';
        const Icon = isTorii ? Building2 : School;
        return (
          <div
            key={blk.blockName}
            onClick={() => navigate(`/blocks/${blk.slug}`)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') navigate(`/blocks/${blk.slug}`);
            }}
            className="group cursor-pointer bg-white border border-slate-200 rounded-xl shadow-sm hover:border-orange-400 hover:shadow transition-all overflow-hidden"
          >
            <div className="px-5 py-4 flex items-center justify-between border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-orange-50 text-orange-600 flex items-center justify-center">
                  <Icon className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 group-hover:text-orange-700">
                    {blk.blockName}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {formatNumber(blk.issuedUnits)} in use
                    {blk.availableUnits > 0 ? ` · ${blk.availableUnits} avail` : ''}
                    {blk.damagedUnits > 0 ? ` · ${blk.damagedUnits} damaged` : ''}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xl font-bold text-slate-900">
                  {formatNumber(blk.totalUnits)}
                </span>
                <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-orange-600" />
              </div>
            </div>

            <div className="divide-y divide-slate-100" onClick={(e) => e.stopPropagation()}>
              {(blk.floors || []).map((flr) => (
                <Link
                  key={flr.floorName}
                  to={`/blocks/${blk.slug}?floor=${encodeURIComponent(flr.floorName)}`}
                  className="px-5 py-2.5 flex items-center justify-between text-sm hover:bg-orange-50/40 transition-colors"
                >
                  <span className="inline-flex items-center gap-2 font-medium text-slate-700">
                    <Layers className="w-3.5 h-3.5 text-orange-500" />
                    <span>{flr.floorName}</span>
                  </span>
                  <span className="inline-flex items-center gap-2">
                    <strong className="text-slate-900">{formatNumber(flr.totalUnits)}</strong>
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                  </span>
                </Link>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
