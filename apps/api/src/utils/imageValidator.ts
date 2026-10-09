import crypto from 'crypto';
import imageSize from 'image-size';
import { MAX_IMAGE_FILE_SIZE_BYTES } from '@streetlight-care/shared';

export interface ImageValidationResult {
  isValid: boolean;
  detectedMimeType?: string;
  detectedExtension?: string;
  widthPx?: number;
  heightPx?: number;
  sha256Hash: string;
  error?: string;
}

/**
 * Checks binary magic numbers for JPEG, PNG, and WebP
 */
export function detectMagicNumber(buffer: Buffer): { mimeType: string; ext: string } | null {
  if (buffer.length < 12) {
    return null;
  }

  // 1. JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mimeType: 'image/jpeg', ext: 'jpg' };
  }

  // 2. PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { mimeType: 'image/png', ext: 'png' };
  }

  // 3. WebP: RIFF ... WEBP
  // Bytes 0-3: 'RIFF' (0x52, 0x49, 0x46, 0x46)
  // Bytes 8-11: 'WEBP' (0x57, 0x45, 0x42, 0x50)
  if (
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50
  ) {
    return { mimeType: 'image/webp', ext: 'webp' };
  }

  return null;
}

/**
 * Full security validation of uploaded image buffer
 */
export function validateImageBuffer(buffer: Buffer): ImageValidationResult {
  const sha256Hash = crypto.createHash('sha256').update(buffer).digest('hex');

  // Check 1: File size
  if (buffer.length > MAX_IMAGE_FILE_SIZE_BYTES) {
    return {
      isValid: false,
      sha256Hash,
      error: `Image size exceeds the maximum permitted limit of 10 MB (received ${Math.round(buffer.length / 1024 / 1024)} MB).`,
    };
  }

  if (buffer.length < 20) {
    return {
      isValid: false,
      sha256Hash,
      error: 'File is too small or truncated to be a valid image.',
    };
  }

  // Check 2: Binary magic numbers
  const magic = detectMagicNumber(buffer);
  if (!magic) {
    return {
      isValid: false,
      sha256Hash,
      error: 'Invalid file signature. Only real JPEG, PNG, or WebP images are permitted.',
    };
  }

  // Check 3: Decode dimensions to reject corrupt or forged files
  try {
    const dimensions = imageSize(buffer);
    if (!dimensions || !dimensions.width || !dimensions.height) {
      return {
        isValid: false,
        sha256Hash,
        error: 'Image is corrupt or dimensions could not be decoded.',
      };
    }

    if (dimensions.width < 1 || dimensions.height < 1) {
      return {
        isValid: false,
        sha256Hash,
        error: 'Image dimensions must be at least 1x1.',
      };
    }

    // Limit maximum dimensions to 12000px to prevent decompression bombs
    if (dimensions.width > 12000 || dimensions.height > 12000) {
      return {
        isValid: false,
        sha256Hash,
        error: 'Image dimensions exceed permissible resolution limit.',
      };
    }

    return {
      isValid: true,
      detectedMimeType: magic.mimeType,
      detectedExtension: magic.ext,
      widthPx: dimensions.width,
      heightPx: dimensions.height,
      sha256Hash,
    };
  } catch {
    return {
      isValid: false,
      sha256Hash,
      error: 'Corrupt image payload. File could not be decoded as a valid image.',
    };
  }
}
