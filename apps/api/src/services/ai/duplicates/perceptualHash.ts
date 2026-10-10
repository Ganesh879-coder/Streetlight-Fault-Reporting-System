import { PNG } from 'pngjs';
import jpeg from 'jpeg-js';

/**
 * Calculates a 64-bit Difference Hash (dHash) from image bytes.
 * dHash tracks relative gradients across adjacent pixels and is resilient
 * against minor compression artifacts, brightness changes, and resizing.
 */
export async function computePerceptualHash(
  imageBuffer: Buffer,
  mimeType: string
): Promise<string> {
  try {
    let width = 0;
    let height = 0;
    let data: Uint8Array | Buffer;

    if (mimeType.includes('png')) {
      const png = PNG.sync.read(imageBuffer);
      width = png.width;
      height = png.height;
      data = png.data;
    } else if (mimeType.includes('jpeg') || mimeType.includes('jpg')) {
      const raw = jpeg.decode(imageBuffer, { useTArray: true, maxMemoryUsageInMB: 64 });
      width = raw.width;
      height = raw.height;
      data = raw.data;
    } else {
      // Fallback for WebP or other formats: sample byte intervals
      return computeFallbackHash(imageBuffer);
    }

    if (width === 0 || height === 0 || !data) {
      return computeFallbackHash(imageBuffer);
    }

    // Downsample to 9x8 luminance grid (72 values)
    const targetW = 9;
    const targetH = 8;
    const grid: number[] = new Array(targetW * targetH).fill(0);

    for (let gy = 0; gy < targetH; gy++) {
      for (let gx = 0; gx < targetW; gx++) {
        // Nearest neighbor coordinate in original image
        const origX = Math.floor((gx / targetW) * width);
        const origY = Math.floor((gy / targetH) * height);
        const idx = (origY * width + origX) * 4;

        const r = data[idx] ?? 0;
        const g = data[idx + 1] ?? 0;
        const b = data[idx + 2] ?? 0;

        // Perceived luminance formula (ITU-R BT.601)
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        grid[gy * targetW + gx] = lum;
      }
    }

    // Compute 64-bit gradient differences (left vs right)
    let hashHex = '';
    let currentByte = 0;
    let bitCount = 0;

    for (let row = 0; row < targetH; row++) {
      for (let col = 0; col < 8; col++) {
        const left = grid[row * targetW + col];
        const right = grid[row * targetW + col + 1];

        currentByte = (currentByte << 1) | (left > right ? 1 : 0);
        bitCount++;

        if (bitCount === 4) {
          hashHex += currentByte.toString(16);
          currentByte = 0;
          bitCount = 0;
        }
      }
    }

    return hashHex.padStart(16, '0');
  } catch (_err) {
    return computeFallbackHash(imageBuffer);
  }
}

/**
 * Fallback deterministic perceptual sample hash if full image decoding fails
 */
function computeFallbackHash(buffer: Buffer): string {
  let hashHex = '';
  const step = Math.max(1, Math.floor(buffer.length / 16));
  for (let i = 0; i < 16; i++) {
    const val = buffer[i * step] ?? 0;
    hashHex += (val % 16).toString(16);
  }
  return hashHex;
}

/**
 * Calculates Hamming distance (number of differing bits) between two hexadecimal hashes.
 */
export function calculateHammingDistance(hash1: string, hash2: string): number {
  if (!hash1 || !hash2) return 64;

  const len = Math.min(hash1.length, hash2.length);
  let distance = 0;

  for (let i = 0; i < len; i++) {
    const n1 = parseInt(hash1[i], 16) || 0;
    const n2 = parseInt(hash2[i], 16) || 0;
    let xor = n1 ^ n2;

    // Count set bits
    while (xor > 0) {
      distance += xor & 1;
      xor >>= 1;
    }
  }

  // Account for length differences
  distance += Math.abs(hash1.length - hash2.length) * 4;
  return distance;
}

/**
 * Computes percentage similarity from Hamming distance (64-bit baseline)
 */
export function hammingDistanceToSimilarityPercentage(distance: number, totalBits: number = 64): number {
  const diff = Math.min(totalBits, Math.max(0, distance));
  const sim = ((totalBits - diff) / totalBits) * 100;
  return parseFloat(sim.toFixed(1));
}
