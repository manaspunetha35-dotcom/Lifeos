export interface CompressedImage {
  dataUrl: string;
  base64: string;
  mimeType: 'image/jpeg';
  sizeBytes: number;
}

/**
 * Compresses an uploaded image file client-side using HTMLCanvas so private journal
 * and meal thumbnails stay well below Firestore document limits and upload fast.
 */
export function compressImageFile(
  file: File,
  maxDimension = 900,
  quality = 0.72
): Promise<CompressedImage> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Please choose a valid image file (JPEG, PNG, or WebP).'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read selected image.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Could not decode selected image.'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDimension || height > maxDimension) {
          const ratio = Math.min(maxDimension / width, maxDimension / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable for compression.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        let q = quality;
        let dataUrl = canvas.toDataURL('image/jpeg', q);
        // Keep base64 comfortably under ~220KB so Firestore doc size stays safe
        while (dataUrl.length > 260_000 && q > 0.35) {
          q -= 0.1;
          dataUrl = canvas.toDataURL('image/jpeg', q);
        }
        if (dataUrl.length > 300_000) {
          reject(new Error('Image is still too large after compression. Try a smaller photo.'));
          return;
        }
        const base64 = dataUrl.split(',')[1] ?? '';
        resolve({
          dataUrl,
          base64,
          mimeType: 'image/jpeg',
          sizeBytes: Math.round((base64.length * 3) / 4),
        });
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
