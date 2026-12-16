import { useState, useEffect } from 'react';
import { X, PlusCircle, MinusCircle } from 'lucide-react';
import { adminApi } from '../services/api';
import { useToast } from '../context/ToastContext';
import ImagePickerField from './ImagePickerField';

export default function EditInventoryModal({ item, onClose, onSuccess }) {
  const { addToast } = useToast();
  const [domainGroup, setDomainGroup] = useState(item?.domainGroup || '');
  const [stockType, setStockType] = useState(item?.stockType || '');
  const [stockName, setStockName] = useState(item?.stockName || '');
  const [specification, setSpecification] = useState(item?.specification || '');
  const [condition, setCondition] = useState(item?.condition || 'Good');
  const [remarks, setRemarks] = useState(item?.remarks || '');
  const [imageUrl, setImageUrl] = useState(item?.imageUrl || '');

  // Optional quantity change right inside Edit
  const [qtyMode, setQtyMode] = useState('none'); // 'none' | 'increase' | 'decrease'
  const [qtyAmount, setQtyAmount] = useState(1);
  const [reason, setReason] = useState('Updated by administrator');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!item) return;
    setDomainGroup(item.domainGroup || '');
    setStockType(item.stockType || '');
    setStockName(item.stockName || '');
    setSpecification(item.specification || '');
    setCondition(item.condition || 'Good');
    setRemarks(item.remarks || '');
    setImageUrl(item.imageUrl || '');
    setQtyMode('none');
    setQtyAmount(1);
    setReason('Updated by administrator');
  }, [item]);

  if (!item) return null;

  const currentQty = Number(item.quantity) || 0;
  const delta = Number(qtyAmount) || 0;
  const projectedQty =
    qtyMode === 'increase'
      ? currentQty + delta
      : qtyMode === 'decrease'
      ? currentQty - delta
      : currentQty;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (qtyMode !== 'none' && projectedQty < 0) {
      addToast('Quantity cannot become negative.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      await adminApi.updateInventory(item.allocationId, {
        domainGroup,
        stockType,
        stockName,
        specification,
        condition,
        remarks,
        imageUrl,
        reason: reason.trim() || 'Updated by administrator',
      });

      if (qtyMode !== 'none' && delta > 0) {
        await adminApi.adjustQuantity(item.allocationId, {
          mode: qtyMode,
          amount: delta,
          reason: reason.trim() || `Quantity ${qtyMode}d during edit`,
        });
      }

      addToast('Changes saved.');
      onSuccess?.();
      onClose();
    } catch (err) {
      addToast(err.response?.data?.error || 'Update failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-lg w-full p-6 my-8">
        <div className="flex items-center justify-between pb-3 border-b border-slate-200">
          <div>
            <h3 className="text-lg font-bold text-slate-900">Edit Item</h3>
            {item.roomName && (
              <p className="text-xs text-slate-500">
                {item.blockName} · {item.floorName} · {item.roomName}
              </p>
            )}
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          {/* Quick Quantity Section right inside Edit */}
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-700">
                Quantity in {item.roomName || 'this location'}:{' '}
                <strong className="text-slate-900 text-sm">{currentQty}</strong>
              </span>
              {qtyMode !== 'none' && (
                <span className="font-semibold text-orange-700">
                  New Qty: <strong>{projectedQty}</strong>
                </span>
              )}
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => setQtyMode('none')}
                className={`py-1.5 px-2 rounded-lg text-xs font-medium border ${
                  qtyMode === 'none'
                    ? 'bg-slate-800 text-white border-slate-800'
                    : 'bg-white text-slate-600 border-slate-200'
                }`}
              >
                Keep Same
              </button>
              <button
                type="button"
                onClick={() => setQtyMode('increase')}
                className={`flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg text-xs font-medium border ${
                  qtyMode === 'increase'
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-white text-emerald-700 border-emerald-200'
                }`}
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span>Add (+)</span>
              </button>
              <button
                type="button"
                onClick={() => setQtyMode('decrease')}
                className={`flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg text-xs font-medium border ${
                  qtyMode === 'decrease'
                    ? 'bg-rose-600 text-white border-rose-600'
                    : 'bg-white text-rose-700 border-rose-200'
                }`}
              >
                <MinusCircle className="w-3.5 h-3.5" />
                <span>Reduce (-)</span>
              </button>
            </div>

            {qtyMode !== 'none' && (
              <div className="grid grid-cols-2 gap-2 pt-1">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    {qtyMode === 'increase' ? 'Add how many?' : 'Reduce how many?'}
                  </label>
                  <input
                    required
                    type="number"
                    min="1"
                    max={qtyMode === 'decrease' ? currentQty : undefined}
                    value={qtyAmount}
                    onChange={(e) => setQtyAmount(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-sm bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Note / Reason
                  </label>
                  <input
                    required
                    type="text"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-sm bg-white border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Item Name *</label>
              <input
                required
                value={stockName}
                onChange={(e) => setStockName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Condition</label>
              <select
                value={condition}
                onChange={(e) => setCondition(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              >
                <option value="Good">Good</option>
                <option value="Damaged">Damaged</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Main Category</label>
              <input
                value={domainGroup}
                onChange={(e) => setDomainGroup(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Sub-Type</label>
              <input
                required
                value={stockType}
                onChange={(e) => setStockType(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <ImagePickerField value={imageUrl} onChange={setImageUrl} label="Item Picture" />

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Details / Specification
            </label>
            <input
              value={specification}
              onChange={(e) => setSpecification(e.target.value)}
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
              disabled={submitting || projectedQty < 0}
              className="px-5 py-2 text-sm font-semibold text-white bg-orange-600 rounded-lg hover:bg-orange-700 disabled:opacity-50"
            >
              {submitting ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
