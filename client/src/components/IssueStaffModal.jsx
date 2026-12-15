import { useState } from 'react';
import { X, UserPlus } from 'lucide-react';
import { adminApi } from '../services/api';
import { useToast } from '../context/ToastContext';

export default function IssueStaffModal({ item, onClose, onSuccess }) {
  const { addToast } = useToast();
  const [employeeName, setEmployeeName] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [issuedDate, setIssuedDate] = useState(new Date().toISOString().slice(0, 10));
  const [conditionAtIssue, setConditionAtIssue] = useState(item?.condition || 'Good');
  const [specification, setSpecification] = useState(item?.specification || '');
  const [remarks, setRemarks] = useState('');
  const [reason, setReason] = useState('Issued to staff member');
  const [submitting, setSubmitting] = useState(false);

  if (!item) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await adminApi.issueToStaff({
        sourceAllocationId: item.allocationId,
        employeeName,
        quantity: Number(quantity),
        issuedDate,
        conditionAtIssue,
        specification,
        remarks,
        reason,
      });
      addToast(res.message);
      onSuccess?.();
      onClose();
    } catch (err) {
      addToast(err.response?.data?.error || 'Issue failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="bg-white rounded-xl border border-slate-200 shadow-xl max-w-md w-full p-6">
        <div className="flex items-center justify-between pb-3 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <UserPlus className="w-5 h-5 text-orange-600" />
            <h3 className="text-lg font-semibold text-slate-900">Issue Asset to Employee</h3>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="mt-3 p-3 rounded-lg bg-slate-50 border border-slate-200 text-sm">
          <div className="font-semibold text-slate-900">{item.stockName || item.stockType}</div>
          <div className="text-xs text-slate-500">
            Source: {item.roomName} (Available: {item.quantity})
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Employee Name *</label>
            <input
              required
              value={employeeName}
              onChange={(e) => setEmployeeName(e.target.value)}
              placeholder="Full name of staff member"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Quantity *</label>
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
              <label className="block text-xs font-medium text-slate-600 mb-1">Issued Date</label>
              <input
                type="date"
                value={issuedDate}
                onChange={(e) => setIssuedDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Condition at Issue
            </label>
            <input
              value={conditionAtIssue}
              onChange={(e) => setConditionAtIssue(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Technical Specification / Serial
            </label>
            <input
              value={specification}
              onChange={(e) => setSpecification(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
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
              {submitting ? 'Issuing...' : 'Issue Asset'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
