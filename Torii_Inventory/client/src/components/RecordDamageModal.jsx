import { useState } from 'react';
import { X, AlertTriangle } from 'lucide-react';
import { adminApi } from '../services/api';
import { useToast } from '../context/ToastContext';

export default function RecordDamageModal({ item, onClose, onSuccess }) {
  const { addToast } = useToast();
  const [damagedQuantity, setDamagedQuantity] = useState(1);
  const [damageCondition, setDamageCondition] = useState('Damaged');
  const [remarks, setRemarks] = useState('');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!item) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await adminApi.recordDamage({
        allocationId: item.allocationId,
        damagedQuantity: Number(damagedQuantity),
        damageCondition,
        remarks,
        reason,
      });
      addToast(res.message);
      onSuccess?.();
      onClose();
    } catch (err) {
      addToast(err.response?.data?.error || 'Failed to record damage', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="bg-white rounded-xl border border-slate-200 shadow-xl max-w-md w-full p-6">
        <div className="flex items-center justify-between pb-3 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-rose-600" />
            <h3 className="text-lg font-semibold text-slate-900">Record Damaged Stock</h3>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="mt-3 p-3 rounded-lg bg-slate-50 border border-slate-200 text-sm">
          <div className="font-semibold text-slate-900">{item.stockName || item.stockType}</div>
          <div className="text-xs text-slate-500">
            Location: {item.roomName} · Total units: {item.quantity}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Damaged Units *
            </label>
            <input
              required
              type="number"
              min="1"
              max={item.quantity}
              value={damagedQuantity}
              onChange={(e) => setDamagedQuantity(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Condition Label
            </label>
            <input
              required
              value={damageCondition}
              onChange={(e) => setDamageCondition(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Damage Remarks</label>
            <textarea
              rows={2}
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Describe the physical damage"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Incident Reason *
            </label>
            <input
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Reported broken during inspection"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-sm font-medium text-white bg-rose-600 rounded-lg hover:bg-rose-700 disabled:opacity-50"
            >
              {submitting ? 'Saving...' : 'Mark as Damaged'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
