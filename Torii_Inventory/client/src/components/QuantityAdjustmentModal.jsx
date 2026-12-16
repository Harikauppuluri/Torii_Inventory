import { useState, useEffect } from 'react';
import { X, PlusCircle, MinusCircle } from 'lucide-react';
import { adminApi } from '../services/api';
import { useToast } from '../context/ToastContext';

export default function QuantityAdjustmentModal({ item, onClose, onSuccess }) {
  const { addToast } = useToast();
  const [selectedLocId, setSelectedLocId] = useState('');
  const [mode, setMode] = useState('increase');
  const [amount, setAmount] = useState(1);
  const [reason, setReason] = useState('Updated by administrator');
  const [submitting, setSubmitting] = useState(false);

  const locationsList = item?.locations?.length ? item.locations : null;

  useEffect(() => {
    if (!item) return;
    setSelectedLocId(locationsList ? locationsList[0].allocationId : item.allocationId);
    setMode('increase');
    setAmount(1);
    setReason('Updated by administrator');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item]);

  if (!item) return null;

  const activeTarget = locationsList
    ? locationsList.find((l) => l.allocationId === selectedLocId) || locationsList[0]
    : item;

  const currentQty = Number(activeTarget?.quantity) || 0;
  const numAmount = Number(amount) || 0;
  const projected = mode === 'increase' ? currentQty + numAmount : currentQty - numAmount;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (projected < 0) {
      addToast('Resulting quantity cannot be negative.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const res = await adminApi.adjustQuantity(activeTarget.allocationId, {
        mode,
        amount: numAmount,
        reason: reason.trim() || 'Updated by administrator',
      });
      addToast(res.message);
      onSuccess?.();
      onClose();
    } catch (err) {
      addToast(err.response?.data?.error || 'Adjustment failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="bg-white rounded-xl border border-slate-200 shadow-xl max-w-md w-full p-6">
        <div className="flex items-center justify-between pb-3 border-b border-slate-200">
          <h3 className="text-lg font-semibold text-slate-900">Add or Reduce Quantity</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="mt-3 p-3 rounded-lg bg-slate-50 border border-slate-200 text-sm">
          <div className="font-semibold text-slate-900">
            {item.displayName || item.stockName || item.stockType}
          </div>
          {!locationsList && (
            <div className="text-xs text-slate-500">
              {item.blockName} → {item.floorName} → {item.roomName}
            </div>
          )}
          <div className="mt-1 text-xs font-medium text-slate-700">
            Current Quantity: <span className="font-bold">{currentQty}</span>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {locationsList && locationsList.length > 1 && (
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Select Room / Location *
              </label>
              <select
                value={activeTarget.allocationId}
                onChange={(e) => setSelectedLocId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              >
                {locationsList.map((loc) => (
                  <option key={loc.allocationId} value={loc.allocationId}>
                    {loc.roomName} (Current: {loc.quantity})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setMode('increase')}
              className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-sm font-medium border ${
                mode === 'increase'
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-700'
                  : 'bg-white border-slate-200 text-slate-600'
              }`}
            >
              <PlusCircle className="w-4 h-4" />
              <span>Add (+)</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('decrease')}
              className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-sm font-medium border ${
                mode === 'decrease'
                  ? 'bg-rose-50 border-rose-300 text-rose-700'
                  : 'bg-white border-slate-200 text-slate-600'
              }`}
            >
              <MinusCircle className="w-4 h-4" />
              <span>Reduce (-)</span>
            </button>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              {mode === 'increase' ? 'How many to add? *' : 'How many to reduce? *'}
            </label>
            <input
              required
              type="number"
              min="1"
              max={mode === 'decrease' ? currentQty : undefined}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:ring-2 focus:ring-orange-500"
            />
            <p
              className={`mt-1 text-xs ${
                projected < 0 ? 'text-rose-600 font-medium' : 'text-slate-500'
              }`}
            >
              New Quantity after save: <strong>{projected}</strong>
            </p>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Reason / Note *
            </label>
            <input
              required
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:ring-2 focus:ring-orange-500"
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
              disabled={submitting || projected < 0}
              className="px-4 py-2 text-sm font-medium text-white bg-orange-600 rounded-lg hover:bg-orange-700 disabled:opacity-50"
            >
              {submitting ? 'Saving...' : 'Save Quantity'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
