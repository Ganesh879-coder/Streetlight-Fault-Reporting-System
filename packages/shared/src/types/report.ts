import { z } from 'zod';

export enum ReportStatus {
  SUBMITTED = 'SUBMITTED',
  AI_REVIEW = 'AI_REVIEW',
  PENDING_VERIFICATION = 'PENDING_VERIFICATION',
  VERIFIED = 'VERIFIED',
  IN_PROGRESS = 'IN_PROGRESS',
  RESOLVED = 'RESOLVED',
  DUPLICATE = 'DUPLICATE',
  REJECTED = 'REJECTED',
  NEEDS_MORE_INFORMATION = 'NEEDS_MORE_INFORMATION',
}

export const ReportStatusSchema = z.nativeEnum(ReportStatus);

export enum FaultCategory {
  OUTAGE = 'OUTAGE',
  FLICKERING = 'FLICKERING',
  BROKEN_FIXTURE = 'BROKEN_FIXTURE',
  DAY_BURNING = 'DAY_BURNING',
  EXPOSED_WIRING = 'EXPOSED_WIRING',
  POLE_DAMAGE = 'POLE_DAMAGE',
  OTHER = 'OTHER',
}

export const FaultCategorySchema = z.nativeEnum(FaultCategory);

export interface GeoLocation {
  latitude: number;
  longitude: number;
  accuracyMeters?: number;
}

export interface Report {
  id: string;
  reportCode: string;
  userId: string;
  userFullName?: string;
  category: FaultCategory;
  description: string;
  status: ReportStatus;
  latitude: number;
  longitude: number;
  gpsAccuracyMeters?: number;
  addressText?: string;
  wardVillage: string;
  evidenceId?: string;
  imageUrl?: string;
  sha256Hash?: string;
  resolvedAt?: string;
  createdAt: string;
  updatedAt: string;
  statusHistory?: StatusHistoryEntry[];
}

export interface StatusHistoryEntry {
  id: string;
  reportId: string;
  oldStatus?: ReportStatus;
  newStatus: ReportStatus;
  changedBy: string;
  changedByName?: string;
  remarks: string;
  createdAt: string;
}

export const CreateReportSchema = z.object({
  category: FaultCategorySchema,
  description: z.string().min(5, 'Please provide at least 5 characters describing the fault').max(1000),
  evidenceId: z.string().uuid('A valid staged evidence ID is required').optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  gpsAccuracyMeters: z.number().positive().optional(),
  addressText: z.string().max(255).optional(),
});

export type CreateReportInput = z.infer<typeof CreateReportSchema>;

export const UpdateStatusSchema = z.object({
  newStatus: ReportStatusSchema,
  remarks: z.string().min(3, 'A clear remark must be provided when updating status').max(500),
});

export type UpdateStatusInput = z.infer<typeof UpdateStatusSchema>;
