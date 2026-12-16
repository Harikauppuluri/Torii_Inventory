import { useEffect, useState } from 'react';
import { X, UserPlus, Edit3 } from 'lucide-react';
import { adminApi } from '../services/api';
import { useToast } from '../context/ToastContext';

export function toDateInputValue(raw) {
  if (!raw) return '';
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    return raw.toISOString().slice(0, 10);
  }
  const s = String(raw).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const dmy = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/.exec(s);
  if (dmy) {
    const [, d, m, y] = dmy;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }
  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString().slice(0, 10);
  }
  return '';
}

export default function StaffAssetModal({
  open,
  staffAsset = null,
  availableAllocations = [],
  onClose,
  onSuccess,
}) {
  const { addToast } = useToast();
  const isEdit = Boolean(staffAsset);

  const [entryMode, setEntryMode] = useState('new'); // 'new' | 'fromStock'
  const [sourceAllocationId, setSourceAllocationId] = useState('');
  const [employeeName, setEmployeeName] = useState('');
  const [stockType, setStockType] = useState('');
  const [stockName, setStockName] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [specification, setSpecification] = useState('');
  const [issuedDate, setIssuedDate] = useState('');
  const [returnDate, setReturnDate] = useState('');
  const [currentCondition, setCurrentCondition] = useState('Good');
  const [returnStatus, setReturnStatus] = useState('Issued');
  const [remarks, setRemarks] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (staffAsset) {
      setEntryMode('new');
      setSourceAllocationId('');
      setEmployeeName(staffAsset.employeeName || '');
      setStockType(staffAsset.inventoryItemId?.stockType || '');
      setStockName(staffAsset.inventoryItemId?.stockName || '');
      setQuantity(staffAsset.quantity ?? 1);
      setSpecification(staffAsset.specification || '');
      setIssuedDate(toDateInputValue(staffAsset.issuedDate));
      setReturnDate(toDateInputValue(staffAsset.returnDate));
      setCurrentCondition(staffAsset.currentCondition || 'Good');
      setReturnStatus(staffAsset.returnStatus || 'Issued');
      setRemarks(staffAsset.remarks || '');
    } else {
      setEntryMode('new');
      setSourceAllocationId('');
      setEmployeeName('');
      setStockType('');
      setStockName('');
      setQuantity(1);
      setSpecification('');
      setIssuedDate(new Date().toISOString().slice(0, 10));
      setReturnDate('');
      setCurrentCondition('Good');
      setReturnStatus('Issued');
      setRemarks('');
    }
  }, [open, staffAsset]);

  if (!open) return null;

  const selectedSource = availableAllocations.find(
    (a) => String(a.allocationId) === String(sourceAllocationId)
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!employeeName.trim()) {
      addToast('Employee name is required.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      if (isEdit) {
        await adminApi.updateStaffAsset(staffAsset._id, {
          employeeName: employeeName.trim(),
          stockType: stockType.trim(),
          stockName: stockName.trim(),
          quantity: Number(quantity),
          specification: specification.trim(),
          issuedDate,
          returnDate: returnDate || null,
          currentCondition,
          returnStatus,
          remarks: remarks.trim(),
          reason: `Edited staff assignment for ${employeeName.trim()}`,
        });
        addToast(`Updated staff inventory for ${employeeName.trim()}.`);
      } else {
        const payload = {
          employeeName: employeeName.trim(),
          quantity: Number(quantity),
          issuedDate: issuedDate || new Date().toISOString().slice(0, 10),
          returnDate: returnDate || null,
          returnStatus,
          conditionAtIssue: currentCondition,
          specification: specification.trim(),
          remarks: remarks.trim(),
          reason: `Issued staff inventory to ${employeeName.trim()}`,
        };
        if (entryMode === 'fromStock' && sourceAllocationId) {
          payload.sourceAllocationId = sourceAllocationId;
        } else {
          payload.stockType = stockType.trim();
          payload.stockName = stockName.trim();
        }
        await adminApi.issueToStaff(payload);
        addToast(`Issued inventory to ${employeeName.trim()}.`);
      }
      onSuccess?.();
      onClose();
    } catch (err) {
      addToast(err.response?.data?.error || 'Failed to save staff inventory.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-lg w-full p-6 my-8">
        <div className="flex items-center justify-between pb-3 border-b border-slate-200">
          <div className="flex items-center gap-2">
            {isEdit ? (
              <Edit3 className="w-5 h-5 text-orange-600" />
            ) : (
              <UserPlus className="w-5 h-5 text-orange-600" />
            )}
            <div>
              <h3 className="text-lg font-bold text-slate-900">
                {isEdit ? 'Edit Staff Inventory' : 'Add / Issue Staff Inventory'}
              </h3>
              <p className="text-xs text-slate-500">
                {isEdit
                  ? 'Modify employee name, item, quantity, issued date, return date, or status.'
                  : 'Assign new or existing inventory to a new or existing employee.'}
              </p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          {!isEdit && availableAllocations.length > 0 && (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setEntryMode('new')}
                className={`py-2 px-3 rounded-lg text-xs font-semibold border ${
                  entryMode === 'new'
                    ? 'bg-orange-600 text-white border-orange-600'
                    : 'bg-slate-50 text-slate-700 border-slate-200'
                }`}
              >
                Enter New / Custom Item
              </button>
              <button
                type="button"
                onClick={() => setEntryMode('fromStock')}
                className={`py-2 px-3 rounded-lg text-xs font-semibold border ${
                  entryMode === 'fromStock'
                    ? 'bg-orange-600 text-white border-orange-600'
                    : 'bg-slate-50 text-slate-700 border-slate-200'
                }`}
              >
                Pick from Available Stock
              </button>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Employee Name (New or Existing Staff) *
            </label>
            <input
              required
              type="text"
              value={employeeName}
              onChange={(e) => setEmployeeName(e.target.value)}
              placeholder="Enter staff / employee full name"
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500"
            />
          </div>

          {!isEdit && entryMode === 'fromStock' ? (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Select Stock Item *
              </label>
              <select
                required
                value={sourceAllocationId}
                onChange={(e) => {
                  const id = e.target.value;
                  setSourceAllocationId(id);
                  const found = availableAllocations.find((a) => String(a.allocationId) === id);
                  if (found) setSpecification(found.specification || '');
                }}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="">Choose item from inventory...</option>
                {availableAllocations.map((a) => (
                  <option key={a.allocationId} value={a.allocationId}>
                    {a.stockName || a.stockType} ({a.roomName} · Qty: {a.quantity})
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Stock Type *
                </label>
                <input
                  required
                  type="text"
                  value={stockType}
                  onChange={(e) => setStockType(e.target.value)}
                  placeholder="e.g. Laptop /Adapter, HDMI"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Item Name *
                </label>
                <input
                  required
                  type="text"
                  value={stockName}
                  onChange={(e) => setStockName(e.target.value)}
                  placeholder="e.g. Dell Latitude 5420"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Quantity *</label>
              <input
                required
                type="number"
                min={isEdit ? 0 : 1}
                max={entryMode === 'fromStock' && selectedSource ? selectedSource.quantity : undefined}
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Date Issued (Calendar) *
              </label>
              <input
                required
                type="date"
                value={issuedDate}
                onChange={(e) => setIssuedDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Return Date (Calendar)
              </label>
              <input
                type="date"
                value={returnDate}
                onChange={(e) => setReturnDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Return Status
              </label>
              <select
                value={returnStatus}
                onChange={(e) => setReturnStatus(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="Issued">Issued</option>
                <option value="Returned">Returned</option>
                <option value="Not Returned">Not Returned</option>
                <option value="Damaged">Damaged</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Asset Condition
              </label>
              <select
                value={currentCondition}
                onChange={(e) => setCurrentCondition(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="Good">Good</option>
                <option value="Damaged">Damaged</option>
                <option value="Needs Repair">Needs Repair</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Technical Specification / Serial
            </label>
            <input
              type="text"
              value={specification}
              onChange={(e) => setSpecification(e.target.value)}
              placeholder="Model, RAM, SSD, serial tag..."
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Remarks</label>
            <input
              type="text"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Optional notes or damage remarks"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-sm font-semibold text-white bg-orange-600 rounded-lg hover:bg-orange-700 disabled:opacity-50"
            >
              {submitting ? 'Saving...' : isEdit ? 'Save Changes' : 'Add & Issue'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
