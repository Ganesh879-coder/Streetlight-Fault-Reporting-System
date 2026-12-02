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

export interface ReportImageMeta {
  id: string;
  imageType: 'INITIAL_REPORT' | 'REPAIR_EVIDENCE';
  imageUrl: string;
  sha256Hash: string;
  fileSizeBytes: number;
  mimeType: string;
  createdAt: string;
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
  streetlightId?: string;
  streetlightPoleNumber?: string;
  priority?: string;
  targetResolutionAt?: string;
  imageUrl?: string;
  sha256Hash?: string;
  repairEvidenceId?: string;
  repairImageUrl?: string;
  repairSha256Hash?: string;
  resolvedBy?: string;
  resolvedByName?: string;
  resolutionNotes?: string;
  resolvedAt?: string;
  createdAt: string;
  updatedAt: string;
  statusHistory?: StatusHistoryEntry[];
  images?: ReportImageMeta[];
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
  streetlightId: z.string().uuid().optional(),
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

export const ResolveReportSchema = z.object({
  remarks: z.string().min(3, 'A clear resolution note of at least 3 characters must be provided').max(1000),
  repairEvidenceId: z.string().uuid('A valid staged repair evidence ID is required').optional(),
});

export type ResolveReportInput = z.infer<typeof ResolveReportSchema>;

export interface AdminStats {
  totalReports: number;
  statusCounts: Record<ReportStatus, number>;
  categoryCounts: Record<FaultCategory, number>;
  pendingTriageCount: number;
  activeRepairsCount: number;
  resolvedCount: number;
  criticalHazardsCount: number;
  avgResolutionTimeHours: number | null;
  weeklyActivity: Array<{
    date: string;
    submitted: number;
    resolved: number;
  }>;
}

export interface AdminReportsFilter {
  page?: number;
  limit?: number;
  search?: string;
  status?: ReportStatus | ReportStatus[];
  category?: FaultCategory | FaultCategory[];
  sortBy?: 'createdAt' | 'updatedAt' | 'reportCode' | 'category' | 'status';
  sortOrder?: 'ASC' | 'DESC';
  allForMap?: boolean;
}
