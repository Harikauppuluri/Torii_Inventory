import { useState, useEffect, useMemo } from 'react';
import { X, Upload, Image as ImageIcon, Loader2, Trash2 } from 'lucide-react';
import { adminApi } from '../services/api';
import { useToast } from '../context/ToastContext';
import SearchBar from './SearchBar';

export default function ManageImagesModal({ open, onClose, onSuccess }) {
  const { addToast } = useToast();
  const [tab, setTab] = useState('item'); // 'item' | 'category'
  const [data, setData] = useState({ images: [], categories: [], subItems: [] });
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [busyKey, setBusyKey] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const res = await adminApi.getAssetImages();
      setData(res);
    } catch {
      addToast('Failed to load images list', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const imageMap = useMemo(() => {
    const m = {};
    for (const img of data.images || []) {
      m[`${img.kind}||${img.key}`] = img.imageUrl;
    }
    return m;
  }, [data.images]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (tab === 'category') {
      return (data.categories || [])
        .filter((c) => !q || c.toLowerCase().includes(q))
        .map((c) => ({
          kind: 'category',
          label: c,
          sub: 'Main Category',
          imageUrl: imageMap[`category||${c.toLowerCase()}`] || '',
        }));
    }
    return (data.subItems || [])
      .filter(
        (it) =>
          !q || it.label.toLowerCase().includes(q) || it.category.toLowerCase().includes(q)
      )
      .map((it) => ({
        kind: 'item',
        label: it.label,
        sub: it.category,
        imageUrl: imageMap[`item||${it.label.toLowerCase()}`] || '',
      }));
  }, [tab, data, imageMap, search]);

  if (!open) return null;

  const handleFileUpload = (row, file) => {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      addToast('Image must be 5 MB or smaller.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      const k = `${row.kind}||${row.label}`;
      setBusyKey(k);
      try {
        const up = await adminApi.uploadImage({ fileName: file.name, dataUrl: reader.result });
        await adminApi.saveAssetImage({
          kind: row.kind,
          label: row.label,
          imageUrl: up.imageUrl,
        });
        addToast(`Picture updated for ${row.label}`);
        await load();
        onSuccess?.();
      } catch (err) {
        addToast(err.response?.data?.error || 'Failed to save picture', 'error');
      } finally {
        setBusyKey('');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleClear = async (row) => {
    const k = `${row.kind}||${row.label}`;
    setBusyKey(k);
    try {
      await adminApi.saveAssetImage({ kind: row.kind, label: row.label, imageUrl: '' });
      addToast(`Removed picture for ${row.label}`);
      await load();
      onSuccess?.();
    } catch {
      addToast('Failed to remove picture', 'error');
    } finally {
      setBusyKey('');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-3xl w-full overflow-hidden my-8">
        <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-lg font-bold text-slate-900">Manage Category & Item Pictures</h3>
            <p className="text-xs text-slate-500">
              Pictures uploaded here automatically reflect across Torii Block, Examination Block, and Search.
            </p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setTab('item')}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold border ${
                  tab === 'item'
                    ? 'bg-indigo-600 text-white border-indigo-600'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                Sub-Inventory Items ({data.subItems?.length || 0})
              </button>
              <button
                type="button"
                onClick={() => setTab('category')}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold border ${
                  tab === 'category'
                    ? 'bg-indigo-600 text-white border-indigo-600'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                Main Categories ({data.categories?.length || 0})
              </button>
            </div>

            <div className="w-full sm:w-64">
              <SearchBar value={search} onChange={setSearch} placeholder="Filter items or categories..." />
            </div>
          </div>

          {loading ? (
            <div className="py-16 flex items-center justify-center gap-2 text-sm text-slate-500">
              <Loader2 className="w-5 h-5 animate-spin text-indigo-600" />
              <span>Loading items...</span>
            </div>
          ) : (
            <div className="max-h-[55vh] overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100">
              {rows.map((row) => {
                const k = `${row.kind}||${row.label}`;
                const isBusy = busyKey === k;
                return (
                  <div
                    key={k}
                    className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/70"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-12 h-12 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-center overflow-hidden shrink-0">
                        {row.imageUrl ? (
                          <img
                            src={row.imageUrl}
                            alt={row.label}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <ImageIcon className="w-5 h-5 text-slate-300" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="font-semibold text-sm text-slate-900 truncate">
                          {row.label}
                        </div>
                        <div className="text-xs text-slate-500">{row.sub}</div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100 cursor-pointer">
                        {isBusy ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Upload className="w-3.5 h-3.5" />
                        )}
                        <span>{row.imageUrl ? 'Change' : 'Upload'}</span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/gif"
                          onChange={(e) => handleFileUpload(row, e.target.files?.[0])}
                          className="hidden"
                          disabled={isBusy}
                        />
                      </label>
                      {row.imageUrl && (
                        <button
                          type="button"
                          onClick={() => handleClear(row)}
                          disabled={isBusy}
                          className="p-1.5 rounded-lg text-rose-600 border border-rose-200 hover:bg-rose-50"
                          title="Remove picture"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
