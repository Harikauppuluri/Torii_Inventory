import { Boxes, CheckCircle2, PackageOpen, AlertTriangle } from 'lucide-react';
import { formatNumber } from '../utils/formatters';

export default function DashboardCards({ summary }) {
  if (!summary) return null;

  const cards = [
    {
      label: 'Total Inventory',
      value: summary.totalInventory ?? summary.totalStock ?? 0,
      sub: `${formatNumber(summary.totalStockTypes || 30)} types`,
      icon: Boxes,
      accent: 'text-indigo-600 bg-indigo-50',
    },
    {
      label: 'In Use / Issued',
      value: summary.issuedInventory ?? summary.issuedStock ?? 0,
      sub: 'Blocks & staff',
      icon: CheckCircle2,
      accent: 'text-slate-700 bg-slate-100',
    },
    {
      label: 'Available',
      value: summary.availableInventory ?? summary.availableStock ?? 0,
      sub:
        summary.floorTaggedAvailableInventory > 0
          ? `${summary.dedicatedAvailableInventory ?? summary.dedicatedAvailableStock ?? 0} store + ${summary.floorTaggedAvailableInventory ?? summary.floorTaggedAvailableStock ?? 0} 1st Fl`
          : 'Unassigned store',
      icon: PackageOpen,
      accent: 'text-emerald-600 bg-emerald-50',
    },
    {
      label: 'Damaged',
      value: summary.damagedInventory ?? summary.damagedStock ?? 0,
      sub: 'Flagged units',
      icon: AlertTriangle,
      accent: 'text-rose-600 bg-rose-50',
    },
  ];

  return (
    <div className="grid grid-cols-2 xl:grid-cols-4 gap-3.5">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <div
            key={card.label}
            className="bg-white border border-slate-200 rounded-xl px-4 py-3.5 shadow-sm flex items-center justify-between gap-3"
          >
            <div className="min-w-0">
              <p className="text-xs font-medium text-slate-500">{card.label}</p>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-2xl font-bold tracking-tight text-slate-900">
                  {formatNumber(card.value)}
                </span>
                <span className="text-[11px] text-slate-400 truncate">{card.sub}</span>
              </div>
            </div>
            <div className={`p-2 rounded-lg shrink-0 ${card.accent}`}>
              <Icon className="w-4 h-4" />
            </div>
          </div>
        );
      })}
    </div>
  );
}
