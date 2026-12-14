import { useState } from 'react';
import { X, ArrowRightLeft } from 'lucide-react';
import { adminApi } from '../services/api';
import { useToast } from '../context/ToastContext';

export default function TransferInventoryModal({ item, locations = [], onClose, onSuccess }) {
  const { addToast } = useToast();
  const [destinationLocationId, setDestinationLocationId] = useState('');
  const [moveToAvailableStock, setMoveToAvailableStock] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!item) return null;

  const destinationOptions = locations.filter(
    (l) => l._id !== item.locationId && l.locationType !== 'Staff Usage'
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await adminApi.transfer({
        sourceAllocationId: item.allocationId,
        destinationLocationId: moveToAvailableStock ? undefined : destinationLocationId,
        moveToAvailableStock,
        quantity: Number(quantity),
        reason,
      });
      addToast(res.message);
      onSuccess?.();
      onClose();
    } catch (err) {
      addToast(err.response?.data?.error || 'Transfer failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="bg-white rounded-xl border border-slate-200 shadow-xl max-w-md w-full p-6">
        <div className="flex items-center justify-between pb-3 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <ArrowRightLeft className="w-5 h-5 text-indigo-600" />
            <h3 className="text-lg font-semibold text-slate-900">Transfer Inventory</h3>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="mt-3 p-3 rounded-lg bg-slate-50 border border-slate-200 text-sm">
          <div className="font-semibold text-slate-900">{item.stockName || item.stockType}</div>
          <div className="text-xs text-slate-500">
            From: {item.blockName} → {item.floorName} → {item.roomName}
          </div>
          <div className="mt-1 text-xs font-medium text-slate-700">
            Available to move: <strong>{item.quantity}</strong>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <label className="flex items-center gap-2 text-sm text-slate-700 bg-emerald-50 border border-emerald-200 rounded-lg p-3 cursor-pointer">
            <input
              type="checkbox"
              checked={moveToAvailableStock}
              onChange={(e) => setMoveToAvailableStock(e.target.checked)}
              className="rounded border-slate-300 text-indigo-600"
            />
            <span>Move directly into Available Stock Store</span>
          </label>

          {!moveToAvailableStock && (
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Destination Room / Location *
              </label>
              <select
                required
                value={destinationLocationId}
                onChange={(e) => setDestinationLocationId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              >
                <option value="">Select destination...</option>
                {destinationOptions.map((loc) => (
                  <option key={loc._id} value={loc._id}>
                    {loc.blockName} → {loc.floorName} → {loc.roomName}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Quantity to Transfer *
            </label>
            <input
              required
              type="number"
              min="1"
              max={item.quantity}
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Reason *</label>
            <input
              required
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Relocated to Seminar Hall for event"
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
              className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-50"
            >
              {submitting ? 'Transferring...' : 'Confirm Transfer'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
