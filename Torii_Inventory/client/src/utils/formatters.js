export function formatNumber(n) {
  return new Intl.NumberFormat('en-IN').format(Number(n) || 0);
}

export function formatDateTime(dateInput) {
  if (!dateInput) return '—';
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return String(dateInput);
  return d.toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

export function getStatusBadgeClass(status, condition = '') {
  const s = (status || '').toLowerCase();
  const c = (condition || '').toLowerCase();
  if (s === 'damaged' || c.includes('damage')) {
    return 'bg-rose-50 text-rose-700 border-rose-200';
  }
  if (s === 'available') {
    return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  }
  if (s === 'not returned') {
    return 'bg-amber-50 text-amber-700 border-amber-200';
  }
  if (s === 'returned') {
    return 'bg-slate-100 text-slate-700 border-slate-200';
  }
  return 'bg-orange-50 text-orange-700 border-orange-200';
}

export function slugifyCategory(name = '') {
  return String(name)
    .toLowerCase()
    .replace(/&/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}
