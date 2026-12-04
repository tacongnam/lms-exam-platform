const ALLOWED_MIME_TYPES: Record<string, string[]> = {
  'exam-documents': ['application/pdf', 'image/png', 'image/jpeg', 'image/webp'],
  'learning-materials': [
    'application/pdf',
    'image/png',
    'image/jpeg',
    'image/webp',
    'audio/mpeg',
    'video/mp4',
  ],
  'student-submissions': [
    'application/pdf',
    'image/png',
    'image/jpeg',
    'application/zip',
    'text/plain',
  ],
};

const MAX_SIZE_BYTES: Record<string, number> = {
  'exam-documents': 10 * 1024 * 1024,
  'learning-materials': 15 * 1024 * 1024,
  'student-submissions': 10 * 1024 * 1024,
};

export function validateFileForBucket(
  file: File,
  bucket: 'exam-documents' | 'learning-materials' | 'student-submissions'
): { valid: boolean; error?: string } {
  const allowed = ALLOWED_MIME_TYPES[bucket];
  const maxBytes = MAX_SIZE_BYTES[bucket];

  if (!allowed.includes(file.type)) {
    return { valid: false, error: `Unsupported file type: ${file.type}` };
  }
  if (file.size > maxBytes) {
    return {
      valid: false,
      error: `File exceeds ${(maxBytes / (1024 * 1024)).toFixed(0)} MB free-tier limit.`,
    };
  }
  return { valid: true };
}

/**
 * Compresses raster images on the client before uploading to preserve Supabase Free 1GB storage.
 */
export async function compressImageIfNeeded(file: File, maxWidth = 1600, quality = 0.8): Promise<File> {
  if (!file.type.startsWith('image/') || file.type === 'image/gif') {
    return file;
  }

  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxWidth / bitmap.width);
  const targetWidth = Math.round(bitmap.width * scale);
  const targetHeight = Math.round(bitmap.height * scale);

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) return file;

  ctx.drawImage(bitmap, 0, 0, targetWidth, targetHeight);
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/webp', quality)
  );
  if (!blob || blob.size >= file.size) return file;

  const baseName = file.name.replace(/\.[^.]+$/, '');
  return new File([blob], `${baseName}.webp`, { type: 'image/webp' });
}
