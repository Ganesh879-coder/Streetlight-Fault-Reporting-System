import { z } from 'zod';
import { FaultCategory } from './report.js';

export enum StreetlightStatus {
  FAULT_REPORTED = 'FAULT_REPORTED', // Red: Fault reported by resident / detected
  PENDING = 'PENDING',               // Yellow: Awaiting triage or verification
  IN_PROGRESS = 'IN_PROGRESS',       // Blue: Maintenance technician dispatched / underway
  SOLVED = 'SOLVED',                 // Green: Repaired, operational and verified
  UNKNOWN = 'UNKNOWN',               // Gray: Registered asset with no active complaint / unverified
}

export const StreetlightStatusSchema = z.nativeEnum(StreetlightStatus);

export interface StreetlightStatusMeta {
  label: string;
  color: string;
  hexColor: string;
  badgeBg: string;
  badgeText: string;
  description: string;
}

export const STREETLIGHT_STATUS_META: Record<StreetlightStatus, StreetlightStatusMeta> = {
  [StreetlightStatus.FAULT_REPORTED]: {
    label: 'Fault Reported',
    color: 'red',
    hexColor: '#ef4444',
    badgeBg: 'rgba(239, 68, 68, 0.15)',
    badgeText: '#ef4444',
    description: 'Active fault reported; pending immediate civic attention',
  },
  [StreetlightStatus.PENDING]: {
    label: 'Pending',
    color: 'yellow',
    hexColor: '#f59e0b',
    badgeBg: 'rgba(245, 158, 11, 0.15)',
    badgeText: '#f59e0b',
    description: 'Complaint undergoing verification and scheduling',
  },
  [StreetlightStatus.IN_PROGRESS]: {
    label: 'In Progress',
    color: 'blue',
    hexColor: '#3b82f6',
    badgeBg: 'rgba(59, 130, 246, 0.15)',
    badgeText: '#3b82f6',
    description: 'Field technician dispatched; repair work in progress',
  },
  [StreetlightStatus.SOLVED]: {
    label: 'Solved',
    color: 'green',
    hexColor: '#10b981',
    badgeBg: 'rgba(16, 185, 129, 0.15)',
    badgeText: '#10b981',
    description: 'Fault repaired; verified operational and working',
  },
  [StreetlightStatus.UNKNOWN]: {
    label: 'Unknown / Unverified',
    color: 'gray',
    hexColor: '#6b7280',
    badgeBg: 'rgba(107, 114, 128, 0.15)',
    badgeText: '#9ca3af',
    description: 'Registered asset with no active complaint or unverified operational status',
  },
};

export interface Streetlight {
  id: string;
  poleNumber: string;
  locality: string;
  wardNumber?: number;
  latitude: number;
  longitude: number;
  poleType?: string;
  lampType?: string;
  status: StreetlightStatus;
  faultCategory?: FaultCategory;
  activeReportId?: string;
  activeReportCode?: string;
  activeReportDescription?: string;
  reportedAt?: string;
  updatedAt: string;
  addressText?: string;
  landmark?: string;
  coordinateSource?: string;
  isVerifiedAsset?: boolean;
  isArchived?: boolean;
  installationDate?: string;
  lastInspectedAt?: string;
  verifiedOperationalStatus?: string;
}

export interface StreetlightMapStats {
  totalStreetlights: number;
  faultReportedCount: number;
  pendingCount: number;
  inProgressCount: number;
  solvedCount: number;
  unknownCount: number;
}

export interface StreetlightFilter {
  status?: string;
  locality?: string;
  wardNumber?: number;
  search?: string;
}

export const UpdateStreetlightStatusSchema = z.object({
  status: StreetlightStatusSchema,
  remarks: z.string().min(3, 'Remarks must have at least 3 characters').max(500),
});

export type UpdateStreetlightStatusInput = z.infer<typeof UpdateStreetlightStatusSchema>;

export const CreateStreetlightSchema = z.object({
  poleNumber: z.string().trim().min(3).max(50),
  locality: z.string().trim().min(2).max(100),
  wardNumber: z.number().int().positive().optional(),
  latitude: z.number().min(15.70).max(16.10),
  longitude: z.number().min(74.30).max(74.70),
  poleType: z.string().max(50).optional(),
  lampType: z.string().max(50).optional(),
  addressText: z.string().max(255).optional(),
  landmark: z.string().max(255).optional(),
  coordinateSource: z.string().max(100).default('MANUAL_SURVEY'),
  isVerifiedAsset: z.boolean().default(false),
  verifiedOperationalStatus: z.enum(['UNKNOWN', 'WORKING', 'DEFECTIVE']).optional(),
});

export type CreateStreetlightInput = z.infer<typeof CreateStreetlightSchema>;

export const UpdateStreetlightSchema = z.object({
  poleNumber: z.string().trim().min(3).max(50).optional(),
  locality: z.string().trim().min(2).max(100).optional(),
  wardNumber: z.number().int().positive().nullable().optional(),
  latitude: z.number().min(15.70).max(16.10).optional(),
  longitude: z.number().min(74.30).max(74.70).optional(),
  poleType: z.string().max(50).optional(),
  lampType: z.string().max(50).optional(),
  addressText: z.string().max(255).optional(),
  landmark: z.string().max(255).optional(),
  coordinateSource: z.string().max(100).optional(),
  isVerifiedAsset: z.boolean().optional(),
  isArchived: z.boolean().optional(),
  verifiedOperationalStatus: z.enum(['UNKNOWN', 'WORKING', 'DEFECTIVE']).optional(),
});

export type UpdateStreetlightInput = z.infer<typeof UpdateStreetlightSchema>;

export const BulkImportStreetlightsSchema = z.object({
  csvText: z.string().min(10, 'CSV content is required').max(500000),
  defaultCoordinateSource: z.string().max(100).default('CSV_IMPORT_UNVERIFIED'),
});

export type BulkImportStreetlightsInput = z.infer<typeof BulkImportStreetlightsSchema>;
