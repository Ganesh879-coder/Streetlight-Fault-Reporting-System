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

export type AllowedMimeType = (typeof ALLOWED_IMAGE_MIME_TYPES)[number];

export const MAX_IMAGE_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

export enum EvidenceStatus {
  STAGED = 'STAGED',
  ATTACHED = 'ATTACHED',
  EXPIRED = 'EXPIRED',
  DISCARDED = 'DISCARDED',
}

export const EvidenceStatusSchema = z.nativeEnum(EvidenceStatus);

export interface EvidenceUpload {
  id: string;
  userId: string;
  mimeType: string;
  fileSizeBytes: number;
  sha256Hash: string;
  widthPx?: number;
  heightPx?: number;
  latitude: number;
  longitude: number;
  gpsAccuracyMeters?: number;
  clientCapturedAt?: string;
  serverReceivedAt: string;
  isOutsideStudyArea: boolean;
  distanceFromCenterKm?: number;
  status: EvidenceStatus;
  expiresAt: string;
  createdAt: string;
}

export const CreateEvidenceSchema = z.object({
  latitude: z.coerce.number().min(-90, 'Latitude must be between -90 and 90').max(90),
  longitude: z.coerce.number().min(-180, 'Longitude must be between -180 and 180').max(180),
  gpsAccuracyMeters: z.coerce.number().positive().max(50000).optional(),
  clientCapturedAt: z.string().optional(),
});

export type CreateEvidenceInput = z.infer<typeof CreateEvidenceSchema>;
