export const AVATAR_MAX_SIZE = 300;
export const AVATAR_QUALITY = 0.8;
export const PORTFOLIO_MAX_SIZE = 1080;
export const PORTFOLIO_QUALITY = 0.78;
export const DEFAULT_MAX_IMAGE_BYTES = 130 * 1024; // ~130 Ko
export const STORAGE_MAX_IMAGE_BYTES = 512 * 1024; // 512 Ko (limite bucket Storage "portfolios")

export function dataUrlToBlob(dataUrl: string): Blob {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) {
    throw new InvalidImageFileError('Format de données image invalide.');
  }
  const header = dataUrl.slice(0, commaIdx);
  const mimeMatch = header.match(/data:([^;]+);base64/);
  const mimeType = mimeMatch?.[1] || 'image/jpeg';
  if (mimeType !== 'image/webp' && mimeType !== 'image/jpeg' && mimeType !== 'image/png') {
    throw new InvalidImageFileError('Format image non autorisé pour le stockage.');
  }
  const binary = atob(dataUrl.slice(commaIdx + 1));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

export class InvalidImageFileError extends Error {
  constructor(message = 'Veuillez sélectionner un fichier image valide.') {
    super(message);
    this.name = 'InvalidImageFileError';
  }
}

export function isValidImageFile(file: File): boolean {
  if (!file || typeof file.type !== 'string') return false;
  if (!file.type.startsWith('image/')) return false;
  // Reject SVG payloads where raster photographs are expected
  if (file.type === 'image/svg+xml') return false;
  return true;
}

let cachedWebPSupport: boolean | null = null;

function supportsWebPEncoding(): boolean {
  if (cachedWebPSupport !== null) return cachedWebPSupport;
  try {
    const probe = document.createElement('canvas');
    probe.width = 1;
    probe.height = 1;
    cachedWebPSupport = probe
      .toDataURL('image/webp', 0.8)
      .startsWith('data:image/webp');
  } catch {
    cachedWebPSupport = false;
  }
  return cachedWebPSupport;
}

function dataUrlByteSize(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return dataUrl.length;
  const base64 = dataUrl.slice(commaIdx + 1);
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  return Math.floor((base64.length * 3) / 4) - padding;
}

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      if (img.naturalWidth <= 0 || img.naturalHeight <= 0) {
        reject(new InvalidImageFileError('Dimensions d’image invalides.'));
        return;
      }
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new InvalidImageFileError('Format d’image invalide ou corrompu.'));
    };
    img.src = objectUrl;
  });
}

function drawResizedCanvas(
  img: HTMLImageElement,
  maxSize: number,
  fillWhiteBackground: boolean
): HTMLCanvasElement {
  let width = img.naturalWidth || img.width;
  let height = img.naturalHeight || img.height;
  const longestSide = Math.max(width, height);

  if (longestSide > maxSize) {
    const ratio = maxSize / longestSide;
    width = Math.max(1, Math.round(width * ratio));
    height = Math.max(1, Math.round(height * ratio));
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas HTML5 indisponible.');
  }

  if (fillWhiteBackground) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, width, height);
  return canvas;
}

function encodeCanvas(
  canvas: HTMLCanvasElement,
  mimeType: 'image/webp' | 'image/jpeg',
  quality: number
): string {
  const clamped = Math.min(1, Math.max(0.35, quality));
  const encoded = canvas.toDataURL(mimeType, clamped);
  if (mimeType === 'image/webp' && !encoded.startsWith('data:image/webp')) {
    return canvas.toDataURL('image/jpeg', clamped);
  }
  return encoded;
}

/**
 * Validates that `file` is a raster image, resizes it proportionally so its
 * longest side does not exceed `maxSize`, and exports it as `image/webp`
 * (falling back to `image/jpeg` when unsupported) starting at `quality` while
 * keeping the resulting payload under `maxBytes` (default ~130 Ko).
 */
export async function compressImage(
  file: File,
  maxSize: number,
  quality: number,
  maxBytes = DEFAULT_MAX_IMAGE_BYTES
): Promise<string> {
  if (!isValidImageFile(file)) {
    throw new InvalidImageFileError();
  }

  const img = await loadImageElement(file);
  const useWebP = supportsWebPEncoding();
  const mimeType: 'image/webp' | 'image/jpeg' = useWebP
    ? 'image/webp'
    : 'image/jpeg';

  const scaleFactors = [1, 0.82, 0.68, 0.54];
  const qualityOffsets = [0, 0.08, 0.16, 0.24, 0.32];

  let lastResult = '';
  for (const scale of scaleFactors) {
    const targetMax = Math.max(120, Math.round(maxSize * scale));
    const canvas = drawResizedCanvas(img, targetMax, !useWebP);

    for (const offset of qualityOffsets) {
      const candidateQuality = Number((quality - offset).toFixed(2));
      if (candidateQuality < 0.4) continue;
      lastResult = encodeCanvas(canvas, mimeType, candidateQuality);
      if (dataUrlByteSize(lastResult) <= maxBytes) {
        return lastResult;
      }
    }
  }

  return lastResult;
}
