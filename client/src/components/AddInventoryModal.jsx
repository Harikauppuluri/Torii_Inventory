import { useState, useEffect, useMemo } from 'react';
import { X, Plus } from 'lucide-react';
import { adminApi } from '../services/api';
import { useToast } from '../context/ToastContext';
import ImagePickerField from './ImagePickerField';

const MAIN_CATEGORIES = [
  'Electronics & Audio-Visual',
  'IT & Computing',
  'Electrical & Power',
  'Fans & Cooling',
  'Storage & Fixtures',
  'Chairs',
  'Tables',
  'Lights',
];

export default function AddInventoryModal({
  open,
  onClose,
  locations = [],
  defaultLocationId = '',
  defaultBlockName = '',
  defaultFloorName = '',
  defaultDomainGroup = '',
  onSuccess,
}) {
  const { addToast } = useToast();
  const [locationMode, setLocationMode] = useState('existing'); // 'existing' | 'new'
  const [blockFilter, setBlockFilter] = useState(defaultBlockName);
  const [floorFilter, setFloorFilter] = useState(defaultFloorName);
  const [locationId, setLocationId] = useState(defaultLocationId);

  // New location fields
  const [newBlockName, setNewBlockName] = useState(defaultBlockName || 'Torii Block');
  const [newFloorName, setNewFloorName] = useState(defaultFloorName || '1st Floor');
  const [newSectionName, setNewSectionName] = useState('Indoor');
  const [newRoomName, setNewRoomName] = useState('');

  // Plain new-item inputs (no existing inventory dropdowns)
  const [categorySelect, setCategorySelect] = useState(defaultDomainGroup || 'Electronics & Audio-Visual');
  const [customCategory, setCustomCategory] = useState('');
  const [stockType, setStockType] = useState('');
  const [stockName, setStockName] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [condition, setCondition] = useState('Good');
  const [imageUrl, setImageUrl] = useState('');
  const [specification, setSpecification] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setLocationMode('existing');
    setBlockFilter(defaultBlockName || '');
    setFloorFilter(defaultFloorName || '');
    setLocationId(defaultLocationId || '');
    setNewBlockName(defaultBlockName || 'Torii Block');
    setNewFloorName(defaultFloorName || '1st Floor');
    setNewSectionName('Indoor');
    setNewRoomName('');

    if (defaultDomainGroup && MAIN_CATEGORIES.includes(defaultDomainGroup)) {
      setCategorySelect(defaultDomainGroup);
      setCustomCategory('');
    } else if (defaultDomainGroup) {
      setCategorySelect('__custom__');
      setCustomCategory(defaultDomainGroup);
    } else {
      setCategorySelect('Electronics & Audio-Visual');
      setCustomCategory('');
    }

    setStockType('');
    setStockName('');
    setQuantity(1);
    setCondition('Good');
    setImageUrl('');
    setSpecification('');
  }, [open, defaultBlockName, defaultFloorName, defaultLocationId, defaultDomainGroup]);

  const blocks = useMemo(() => [...new Set(locations.map((l) => l.blockName))], [locations]);

  const floors = useMemo(
    () => [
      ...new Set(
        locations
          .filter((l) => !blockFilter || l.blockName === blockFilter)
          .map((l) => l.floorName)
      ),
    ],
    [locations, blockFilter]
  );

  const filteredRooms = useMemo(
    () =>
      locations.filter(
        (l) =>
          (!blockFilter || l.blockName === blockFilter) &&
          (!floorFilter || l.floorName === floorFilter)
      ),
    [locations, blockFilter, floorFilter]
  );

  if (!open) return null;

  const isContextLocked = Boolean(defaultBlockName && defaultFloorName);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const chosenCategory =
      categorySelect === '__custom__' ? customCategory.trim() : categorySelect;

    if (!chosenCategory) {
      addToast('Please enter a category name.', 'error');
      return;
    }

    const payload = {
      domainGroup: chosenCategory,
      stockType: stockType.trim() || chosenCategory,
      stockName: stockName.trim(),
      quantity: Number(quantity),
      condition,
      imageUrl,
      specification: specification.trim(),
      reason: `Added new item "${stockName.trim()}"`,
    };

    if (locationMode === 'new') {
      if (!newBlockName.trim() || !newFloorName.trim() || !newRoomName.trim()) {
        addToast('Please enter the new Room / Location name.', 'error');
        return;
      }
      payload.newLocation = {
        blockName: newBlockName.trim(),
        floorName: newFloorName.trim(),
        inventorySection: newSectionName,
        roomName: newRoomName.trim(),
      };
    } else {
      const targetLocId = locationId || (filteredRooms.length === 1 ? filteredRooms[0]._id : '');
      if (!targetLocId) {
        addToast('Please select a room or add a new room.', 'error');
        return;
      }
      payload.locationId = targetLocId;
    }

    setSubmitting(true);
    try {
      await adminApi.addInventory(payload);
      addToast(`Added "${stockName.trim()}" (${quantity}).`);
      onSuccess?.();
      onClose();
    } catch (err) {
      addToast(err.response?.data?.error || 'Failed to add item', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-lg w-full p-6 my-8">
        <div className="flex items-center justify-between pb-3 border-b border-slate-200">
          <div>
            <h3 className="text-lg font-bold text-slate-900">Add New Item</h3>
            {isContextLocked && (
              <p className="text-xs text-orange-600 font-medium">
                {defaultBlockName} · {defaultFloorName}
                {defaultDomainGroup ? ` · ${defaultDomainGroup}` : ''}
              </p>
            )}
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {/* Step 1: Plain Item Name & Sub-Type (NO existing-inventory dropdowns) */}
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                New Item Name *
              </label>
              <input
                required
                autoFocus
                type="text"
                value={stockName}
                onChange={(e) => setStockName(e.target.value)}
                placeholder="Type item name (e.g. Steel Chair, Smart Board, Laser Pointer)"
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Main Category *
                </label>
                <select
                  value={categorySelect}
                  onChange={(e) => setCategorySelect(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-orange-500"
                >
                  {MAIN_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                  <option value="__custom__">+ New Category...</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Sub-Heading / Type *
                </label>
                <input
                  required
                  type="text"
                  value={stockType}
                  onChange={(e) => setStockType(e.target.value)}
                  placeholder="e.g. Chair, Projector, Speaker"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
              </div>
            </div>

            {categorySelect === '__custom__' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  New Category Name *
                </label>
                <input
                  required
                  type="text"
                  value={customCategory}
                  onChange={(e) => setCustomCategory(e.target.value)}
                  placeholder="e.g. Lab Equipment, Stationery"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-orange-500"
                />
              </div>
            )}
          </div>

          {/* Step 2: Quantity & Condition */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Quantity *
              </label>
              <input
                required
                type="number"
                min="1"
                step="1"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-orange-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Condition</label>
              <select
                value={condition}
                onChange={(e) => setCondition(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-orange-500"
              >
                <option value="Good">Good</option>
                <option value="Damaged">Damaged</option>
              </select>
            </div>
          </div>

          {/* Step 3: Where is it placed? (Existing Room on this floor OR Add New Room) */}
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700">Where is it placed?</span>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setLocationMode('existing')}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium ${
                    locationMode === 'existing'
                      ? 'bg-orange-600 text-white'
                      : 'bg-white text-slate-600 border border-slate-200'
                  }`}
                >
                  Pick Room
                </button>
                <button
                  type="button"
                  onClick={() => setLocationMode('new')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium ${
                    locationMode === 'new'
                      ? 'bg-orange-600 text-white'
                      : 'bg-white text-slate-600 border border-slate-200'
                  }`}
                >
                  <Plus className="w-3 h-3" />
                  <span>New Room</span>
                </button>
              </div>
            </div>

            {locationMode === 'existing' ? (
              <div className="space-y-2.5">
                {!isContextLocked && (
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={blockFilter}
                      onChange={(e) => {
                        setBlockFilter(e.target.value);
                        setFloorFilter('');
                        setLocationId('');
                      }}
                      className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                    >
                      <option value="">All Blocks</option>
                      {blocks.map((b) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))}
                    </select>
                    <select
                      value={floorFilter}
                      onChange={(e) => {
                        setFloorFilter(e.target.value);
                        setLocationId('');
                      }}
                      className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                    >
                      <option value="">All Floors</option>
                      {floors.map((f) => (
                        <option key={f} value={f}>
                          {f}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <select
                  required
                  value={locationId}
                  onChange={(e) => setLocationId(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-orange-500"
                >
                  <option value="">Select Room / Location...</option>
                  {filteredRooms.map((r) => (
                    <option key={r._id} value={r._id}>
                      {isContextLocked ? r.roomName : `${r.blockName} · ${r.floorName} · ${r.roomName}`}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {!isContextLocked && (
                  <>
                    <input
                      required
                      value={newBlockName}
                      onChange={(e) => setNewBlockName(e.target.value)}
                      placeholder="Block (e.g. Torii Block)"
                      className="px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
                    />
                    <input
                      required
                      value={newFloorName}
                      onChange={(e) => setNewFloorName(e.target.value)}
                      placeholder="Floor (e.g. 1st Floor)"
                      className="px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
                    />
                  </>
                )}
                <select
                  value={newSectionName}
                  onChange={(e) => setNewSectionName(e.target.value)}
                  className="px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
                >
                  <option value="Indoor">Indoor</option>
                  <option value="Outdoor">Outdoor</option>
                  <option value="Seminar Hall">Seminar Hall</option>
                </select>
                <input
                  required
                  type="text"
                  value={newRoomName}
                  onChange={(e) => setNewRoomName(e.target.value)}
                  placeholder="New Room Name (e.g. Cabin 8)"
                  className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                />
              </div>
            )}
          </div>

          {/* Step 4: Optional Picture & Notes */}
          <ImagePickerField value={imageUrl} onChange={setImageUrl} label="Picture (optional)" />

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Details / Notes (optional)
            </label>
            <input
              type="text"
              value={specification}
              onChange={(e) => setSpecification(e.target.value)}
              placeholder="Brand, model, or any short note"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:ring-2 focus:ring-orange-500"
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
              className="px-5 py-2 text-sm font-semibold text-white bg-orange-600 rounded-lg hover:bg-orange-700 disabled:opacity-50"
            >
              {submitting ? 'Adding...' : 'Save Item'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
