import { adminApi } from '../services/api';

/**
 * Resizes and compresses an uploaded image file in the browser into a compact
 * JPEG data URL (~15-45 KB) so it saves reliably in MongoDB and loads quickly
 * across Admin, Normal User, and Public logins.
 */
export function compressImageFile(file, { maxDim = 480, quality = 0.84 } = {}) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.onload = () => {
      const dataUrl = reader.result;
      if (typeof dataUrl !== 'string') {
        reject(new Error('Invalid image file.'));
        return;
      }

      const img = new Image();
      img.onerror = () => resolve(dataUrl);
      img.onload = () => {
        try {
          const longest = Math.max(img.width || 1, img.height || 1);
          const scale = Math.min(1, maxDim / longest);
          const width = Math.max(1, Math.round((img.width || maxDim) * scale));
          const height = Math.max(1, Math.round((img.height || maxDim) * scale));

          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, width, height);
          ctx.drawImage(img, 0, 0, width, height);

          const compressed = canvas.toDataURL('image/jpeg', quality);
          resolve(compressed.length < dataUrl.length ? compressed : dataUrl);
        } catch {
          resolve(dataUrl);
        }
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

export async function uploadAndSaveAssetPicture({ kind = 'item', label, file }) {
  if (!file) throw new Error('No file selected.');
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('Image must be 10 MB or smaller.');
  }
  const compressedDataUrl = await compressImageFile(file);
  const up = await adminApi.uploadImage({
    fileName: file.name,
    dataUrl: compressedDataUrl,
  });
  await adminApi.saveAssetImage({
    kind,
    label,
    imageUrl: up.imageUrl,
  });
  return up.imageUrl;
}
