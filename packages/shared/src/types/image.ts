import { z } from 'zod';

export enum ImageType {
  INITIAL_REPORT = 'INITIAL_REPORT',
  REPAIR_EVIDENCE = 'REPAIR_EVIDENCE',
}

export const ImageTypeSchema = z.nativeEnum(ImageType);

export interface ReportImage {
  id: string;
  reportId: string;
  imageType: ImageType;
  storagePath: string;
  fileSizeBytes: number;
  mimeType: string;
  sha256Hash: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export const MAX_IMAGE_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB
