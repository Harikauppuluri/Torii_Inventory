export default function FilterDropdown({ label, value, onChange, options = [], allLabel = 'All' }) {
  return (
    <div className="flex items-center gap-2">
      {label && <label className="text-xs font-medium text-slate-500 whitespace-nowrap">{label}</label>}
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
      >
        <option value="">{allLabel}</option>
        {options.map((opt) => {
          const val = typeof opt === 'string' ? opt : opt.value;
          const text = typeof opt === 'string' ? opt : opt.label;
          return (
            <option key={val} value={val}>
              {text}
            </option>
          );
        })}
      </select>
    </div>
  );
}
