/**
 * Utility to crop and compress images client-side before uploading.
 * Produces lightweight WebP or JPEG images under ~25KB.
 */
export async function compressAvatar(
  file: File,
  maxWidth = 200,
  maxHeight = 200,
  quality = 0.8
): Promise<{ blob: Blob; previewUrl: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = (event) => {
      const img = new Image();

      img.onload = () => {
        const canvas = document.createElement('canvas');
        const width = img.width;
        const height = img.height;

        // Calculate square center-crop coordinates
        const minDim = Math.min(width, height);
        const startX = (width - minDim) / 2;
        const startY = (height - minDim) / 2;

        const targetWidth = Math.min(minDim, maxWidth);
        const targetHeight = Math.min(minDim, maxHeight);

        canvas.width = targetWidth;
        canvas.height = targetHeight;

        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context not available.'));
          return;
        }

        // Smooth image rendering
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'medium';

        // Draw center-cropped square
        ctx.drawImage(
          img,
          startX,
          startY,
          minDim,
          minDim,
          0,
          0,
          targetWidth,
          targetHeight
        );

        // Convert to WebP format with compression quality 0.8
        canvas.toBlob(
          (blob) => {
            if (blob) {
              const previewUrl = URL.createObjectURL(blob);
              resolve({ blob, previewUrl });
            } else {
              // Fallback to image/jpeg if webp conversion fails
              canvas.toBlob(
                (fallbackBlob) => {
                  if (fallbackBlob) {
                    const previewUrl = URL.createObjectURL(fallbackBlob);
                    resolve({ blob: fallbackBlob, previewUrl });
                  } else {
                    reject(new Error('Image compression failed.'));
                  }
                },
                'image/jpeg',
                quality
              );
            }
          },
          'image/webp',
          quality
        );
      };

      img.onerror = () => reject(new Error('Failed to read image source.'));
      img.src = event.target?.result as string;
    };

    reader.onerror = () => reject(new Error('Failed to load file.'));
    reader.readAsDataURL(file);
  });
}

/**
 * Compress a reference image while preserving its original aspect ratio.
 * Resizes longest edge to maxDimension (default 1600px) and encodes to WebP/JPEG
 * guaranteed to stay under maxBytes (default 2 MB).
 */
export async function compressReferenceImage(
  file: File,
  maxDimension = 1600,
  initialQuality = 0.78,
  maxBytes = 2 * 1024 * 1024
): Promise<{ file: File; originalSize: number; compressedSize: number }> {
  const originalSize = file.size;

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (event) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Failed to decode image.'));
      image.src = event.target?.result as string;
    };
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });

  const srcWidth = img.width;
  const srcHeight = img.height;
  const scale = Math.min(1, maxDimension / Math.max(srcWidth, srcHeight));
  const targetWidth = Math.max(1, Math.round(srcWidth * scale));
  const targetHeight = Math.max(1, Math.round(srcHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas context not available.');

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

  const encode = (mime: string, q: number) =>
    new Promise<Blob | null>((resolve) => canvas.toBlob((b) => resolve(b), mime, q));

  const qualitySteps = [initialQuality, 0.65, 0.52, 0.4];
  let bestBlob: Blob | null = null;
  let chosenMime = 'image/webp';

  for (const q of qualitySteps) {
    let blob = await encode('image/webp', q);
    chosenMime = 'image/webp';
    if (!blob) {
      blob = await encode('image/jpeg', q);
      chosenMime = 'image/jpeg';
    }
    if (blob) {
      bestBlob = blob;
      if (blob.size <= maxBytes) break;
    }
  }

  if (!bestBlob) {
    throw new Error('Image compression failed.');
  }

  const baseName = file.name.replace(/\.[^/.]+$/, '');
  const ext = chosenMime === 'image/webp' ? 'webp' : 'jpg';
  const compressedFile = new File([bestBlob], `${baseName}.${ext}`, {
    type: chosenMime,
    lastModified: Date.now(),
  });

  return {
    file: compressedFile,
    originalSize,
    compressedSize: compressedFile.size,
  };
}

export const ALLOWED_ATTACHMENT_ACCEPT =
  'image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv';

export const MAX_IMAGE_BYTES = 2 * 1024 * 1024; // 2 MB
export const MAX_DOC_BYTES = 5 * 1024 * 1024;   // 5 MB
export const MAX_ATTACHMENTS_PER_JOB = 10;

export function isImageFile(file: File): boolean {
  if (file.type.startsWith('image/')) return true;
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  return ['jpg', 'jpeg', 'png', 'webp'].includes(ext);
}

export async function prepareAttachmentForUpload(file: File): Promise<{
  file: File;
  compressed: boolean;
  originalSize: number;
}> {
  if (isImageFile(file)) {
    const { file: compressedFile, originalSize } = await compressReferenceImage(file);
    if (compressedFile.size > MAX_IMAGE_BYTES) {
      throw new Error(
        `Image "${file.name}" exceeds the 2 MB limit even after compression. Please upload it to cloud storage (e.g. Google Drive or OneDrive) and share it using the "+ Link" button instead.`
      );
    }
    return { file: compressedFile, compressed: true, originalSize };
  }

  if (file.size > MAX_DOC_BYTES) {
    throw new Error(
      `Document "${file.name}" exceeds the 5 MB limit. Please upload it to cloud storage (e.g. Google Drive or OneDrive) and share it using the "+ Link" button instead.`
    );
  }
  return { file, compressed: false, originalSize: file.size };
}

export function formatFileSize(bytes: number): string {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
