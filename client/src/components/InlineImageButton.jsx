import { useState } from 'react';
import { Camera, ImagePlus, Loader2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { uploadAndSaveAssetPicture } from '../utils/compressImage';

export default function InlineImageButton({
  label,
  kind = 'item',
  hasImage = false,
  onSuccess,
  compact = false,
}) {
  const { isAdmin } = useAuth();
  const { addToast } = useToast();
  const [uploading, setUploading] = useState(false);

  if (!isAdmin || !label) return null;

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploading(true);
    try {
      const imageUrl = await uploadAndSaveAssetPicture({ kind, label, file });
      addToast(`Picture updated for ${label}`);
      onSuccess?.(imageUrl);
    } catch (err) {
      addToast(err.response?.data?.error || err.message || 'Failed to save picture', 'error');
    } finally {
      setUploading(false);
    }
  };

  return (
    <label
      onClick={(e) => e.stopPropagation()}
      title={hasImage ? `Change picture for ${label}` : `Add picture for ${label}`}
      className={`inline-flex items-center gap-1 rounded-md font-medium border cursor-pointer transition-colors shrink-0 ${
        compact ? 'px-2 py-1 text-[11px]' : 'px-2.5 py-1 text-xs'
      } ${
        hasImage
          ? 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-orange-50 hover:text-orange-700 hover:border-orange-200'
          : 'bg-orange-50 text-orange-700 border-orange-200 hover:bg-orange-100'
      }`}
    >
      {uploading ? (
        <Loader2 className="w-3 h-3 animate-spin" />
      ) : hasImage ? (
        <Camera className="w-3 h-3" />
      ) : (
        <ImagePlus className="w-3 h-3" />
      )}
      <span>{uploading ? 'Saving...' : hasImage ? 'Change Image' : 'Add Image'}</span>
      <input
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        onChange={handleFileChange}
        onClick={(e) => e.stopPropagation()}
        className="hidden"
        disabled={uploading}
      />
    </label>
  );
}
