import { useMemo } from 'react';
import {
  Armchair,
  Table2,
  Lightbulb,
  Fan,
  Zap,
  MonitorSpeaker,
  Laptop,
  Archive,
  ChevronRight,
  Inbox,
} from 'lucide-react';
import { formatNumber } from '../utils/formatters';

const DOMAIN_META = {
  'Electronics & Audio-Visual': {
    icon: MonitorSpeaker,
    badge: 'bg-violet-50 text-violet-700 border-violet-100',
  },
  'IT & Computing': { icon: Laptop, badge: 'bg-orange-50 text-orange-700 border-orange-100' },
  'Electrical & Power': { icon: Zap, badge: 'bg-orange-50 text-orange-700 border-orange-100' },
  'Fans & Cooling': { icon: Fan, badge: 'bg-sky-50 text-sky-700 border-sky-100' },
  'Storage & Fixtures': { icon: Archive, badge: 'bg-emerald-50 text-emerald-700 border-emerald-100' },
  Chairs: { icon: Armchair, badge: 'bg-orange-50 text-orange-700 border-orange-100' },
  Tables: { icon: Table2, badge: 'bg-slate-100 text-slate-700 border-slate-200' },
  Lights: { icon: Lightbulb, badge: 'bg-amber-50 text-amber-700 border-amber-100' },
};

const DEFAULT_ORDER = [
  'Electronics & Audio-Visual',
  'IT & Computing',
  'Electrical & Power',
  'Fans & Cooling',
  'Storage & Fixtures',
  'Chairs',
  'Tables',
  'Lights',
];

export default function GroupedInventoryView({
  rows = [],
  domainOrder = DEFAULT_ORDER,
  categoryImages = {},
  onSelectCategory,
  emptyMessage = 'No matching categories found.',
}) {
  const groups = useMemo(() => {
    const map = new Map();
    for (const row of rows) {
      const domain = row.domainGroup || 'Other Equipment';
      if (!map.has(domain)) {
        map.set(domain, {
          domain,
          totalQuantity: 0,
          damagedQuantity: 0,
          availableQuantity: 0,
          items: [],
          subNames: new Set(),
        });
      }
      const g = map.get(domain);
      g.totalQuantity += row.totalQuantity;
      g.damagedQuantity += row.damagedQuantity || 0;
      g.availableQuantity += row.availableQuantity || 0;
      g.items.push(row);
      g.subNames.add(row.displayType || row.displayName);
    }

    return Array.from(map.values())
      .map((g) => ({
        ...g,
        subCount: g.subNames.size,
      }))
      .sort((a, b) => {
        const ia = domainOrder.indexOf(a.domain);
        const ib = domainOrder.indexOf(b.domain);
        if (ia !== -1 && ib !== -1) return ia - ib;
        if (ia !== -1) return -1;
        if (ib !== -1) return 1;
        return b.totalQuantity - a.totalQuantity;
      });
  }, [rows, domainOrder]);

  if (groups.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl py-16 px-4 text-center">
        <Inbox className="w-10 h-10 text-slate-300 mx-auto mb-3" />
        <p className="text-sm font-medium text-slate-700">{emptyMessage}</p>
      </div>
    );
  }

  return (
    <div className="bg-white border border-slate-200 rounded-xl shadow-sm divide-y divide-slate-100 overflow-hidden">
      {groups.map((group) => {
        const meta = DOMAIN_META[group.domain] || {
          icon: Archive,
          badge: 'bg-slate-100 text-slate-700 border-slate-200',
        };
        const Icon = meta.icon;
        const catImage = categoryImages[group.domain.toLowerCase()];

        return (
          <div
            key={group.domain}
            onClick={() => onSelectCategory?.(group)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') onSelectCategory?.(group);
            }}
            className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left hover:bg-orange-50/40 transition-colors group cursor-pointer"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div
                className={`w-11 h-11 rounded-lg border flex items-center justify-center overflow-hidden shrink-0 ${
                  catImage ? 'border-slate-200 bg-white' : meta.badge
                }`}
              >
                {catImage ? (
                  <img src={catImage} alt={group.domain} className="w-full h-full object-cover" />
                ) : (
                  <Icon className="w-5 h-5" />
                )}
              </div>
              <div className="min-w-0">
                <div className="text-base font-semibold text-slate-900 group-hover:text-orange-700">
                  {group.domain}
                </div>
                <div className="text-xs text-slate-500 truncate">
                  {group.items.length} type{group.items.length === 1 ? '' : 's'}
                  {group.items.length <= 3
                    ? ` · ${group.items.map((i) => i.displayName).join(', ')}`
                    : ''}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              {group.availableQuantity > 0 && (
                <span className="hidden sm:inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                  {group.availableQuantity} Avail
                </span>
              )}
              {group.damagedQuantity > 0 && (
                <span className="hidden sm:inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium bg-rose-50 text-rose-700 border border-rose-200">
                  {group.damagedQuantity} Damaged
                </span>
              )}
              <span className="inline-flex items-center justify-center min-w-[3rem] px-3 py-1 rounded-lg bg-slate-100 text-sm font-bold text-slate-900">
                {formatNumber(group.totalQuantity)}
              </span>
              <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-orange-600 transition-transform group-hover:translate-x-0.5" />
            </div>
          </div>
        );
      })}
    </div>
  );
}
