import { useState } from 'react';
import { X, RotateCcw } from 'lucide-react';
import { adminApi } from '../services/api';
import { useToast } from '../context/ToastContext';

export default function ReturnStaffModal({ staffAsset, locations = [], onClose, onSuccess }) {
  const { addToast } = useToast();
  const availLoc = locations.find((l) => l.locationType === 'Available Stock');
  const [destinationLocationId, setDestinationLocationId] = useState(availLoc?._id || '');
  const [returnDate, setReturnDate] = useState(new Date().toISOString().slice(0, 10));
  const [returnCondition, setReturnCondition] = useState(staffAsset?.currentCondition || 'Good');
  const [remarks, setRemarks] = useState('');
  const [reason, setReason] = useState('Returned by staff member');
  const [submitting, setSubmitting] = useState(false);

  if (!staffAsset) return null;

  const returnLocations = locations.filter((l) => l.locationType !== 'Staff Usage');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await adminApi.returnStaffAsset({
        staffAssetId: staffAsset._id,
        destinationLocationId,
        returnDate,
        returnCondition,
        remarks,
        reason,
      });
      addToast(res.message);
      onSuccess?.();
      onClose();
    } catch (err) {
      addToast(err.response?.data?.error || 'Return failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="bg-white rounded-xl border border-slate-200 shadow-xl max-w-md w-full p-6">
        <div className="flex items-center justify-between pb-3 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <RotateCcw className="w-5 h-5 text-orange-600" />
            <h3 className="text-lg font-semibold text-slate-900">Record Returned Asset</h3>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="mt-3 p-3 rounded-lg bg-slate-50 border border-slate-200 text-sm">
          <div className="font-semibold text-slate-900">
            {staffAsset.inventoryItemId?.stockName || staffAsset.inventoryItemId?.stockType}
          </div>
          <div className="text-xs text-slate-500">
            Issued to: <strong>{staffAsset.employeeName}</strong> (Qty: {staffAsset.quantity})
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Return Destination Location *
            </label>
            <select
              required
              value={destinationLocationId}
              onChange={(e) => setDestinationLocationId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            >
              <option value="">Select destination...</option>
              {returnLocations.map((loc) => (
                <option key={loc._id} value={loc._id}>
                  {loc.blockName} → {loc.floorName} → {loc.roomName}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Return Date (Calendar) *
              </label>
              <input
                required
                type="date"
                value={returnDate}
                onChange={(e) => setReturnDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Condition at Return
              </label>
              <select
                value={returnCondition}
                onChange={(e) => setReturnCondition(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              >
                <option value="Good">Good</option>
                <option value="Damaged">Damaged</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Remarks</label>
            <input
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Audit Reason *</label>
            <input
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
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
              className="px-4 py-2 text-sm font-medium text-white bg-orange-600 rounded-lg hover:bg-orange-700 disabled:opacity-50"
            >
              {submitting ? 'Saving...' : 'Confirm Return'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
