import { z } from 'zod';
import { FaultCategory, FaultCategorySchema } from './report.js';

export enum RiskLevel {
  LOW = 'LOW',
  MEDIUM = 'MEDIUM',
  HIGH = 'HIGH',
  INCONCLUSIVE = 'INCONCLUSIVE',
}

export const RiskLevelSchema = z.nativeEnum(RiskLevel);

export enum StreetlightPresence {
  YES = 'YES',
  NO = 'NO',
  UNCERTAIN = 'UNCERTAIN',
}

export const StreetlightPresenceSchema = z.nativeEnum(StreetlightPresence);

export enum VisualSeverity {
  LOW = 'LOW',
  MEDIUM = 'MEDIUM',
  HIGH = 'HIGH',
  UNKNOWN = 'UNKNOWN',
}

export const VisualSeveritySchema = z.nativeEnum(VisualSeverity);

export enum AiJobStatus {
  PENDING = 'PENDING',
  PROCESSING = 'PROCESSING',
  COMPLETED = 'COMPLETED',
  PARTIAL = 'PARTIAL',
  FAILED = 'FAILED',
}

export const AiJobStatusSchema = z.nativeEnum(AiJobStatus);

export enum AiReviewState {
  PENDING = 'PENDING',
  CONFIRMED = 'CONFIRMED',
  INCONCLUSIVE = 'INCONCLUSIVE',
  FURTHER_INSPECTION_REQUIRED = 'FURTHER_INSPECTION_REQUIRED',
  REJECTED = 'REJECTED',
}

export const AiReviewStateSchema = z.nativeEnum(AiReviewState);

export enum VisionAnalysisState {
  SUCCESS = 'SUCCESS',
  NOT_CONFIGURED = 'NOT_CONFIGURED',
  FAILED = 'FAILED',
  UNAVAILABLE = 'UNAVAILABLE',
  NOT_SUITABLE = 'NOT_SUITABLE',
}

export const VisionAnalysisStateSchema = z.nativeEnum(VisionAnalysisState);

export enum AuthenticityDetectorState {
  SUCCESS = 'SUCCESS',
  NOT_CONFIGURED = 'NOT_CONFIGURED',
  FAILED = 'FAILED',
  UNAVAILABLE = 'UNAVAILABLE',
}

export const AuthenticityDetectorStateSchema = z.nativeEnum(AuthenticityDetectorState);

export enum AuthenticityRiskLevel {
  LOW_RISK = 'LOW_RISK',
  MEDIUM_RISK = 'MEDIUM_RISK',
  HIGH_RISK = 'HIGH_RISK',
  INCONCLUSIVE = 'INCONCLUSIVE',
  NOT_CONFIGURED = 'NOT_CONFIGURED',
  FAILED = 'FAILED',
}

export const AuthenticityRiskLevelSchema = z.nativeEnum(AuthenticityRiskLevel);

// ==========================================
// Component Findings Schemas
// ==========================================

export const VisionFindingSchema = z.object({
  streetlightPresent: StreetlightPresenceSchema,
  visibleCategories: z.array(FaultCategorySchema),
  observations: z.array(z.string().max(500)),
  confidence: z.number().min(0).max(1).nullable().optional(),
  visualSeverity: VisualSeveritySchema,
  suitableForAnalysis: z.boolean(),
  limitations: z.array(z.string().max(500)),
  provider: z.string().max(100),
  model: z.string().max(100),
  analyzedAt: z.string(),
  state: VisionAnalysisStateSchema,
  errorDetails: z.string().nullable().optional(),
});

export type VisionFinding = z.infer<typeof VisionFindingSchema>;

export const AuthenticityFindingSchema = z.object({
  provider: z.string().max(100),
  model: z.string().max(100).nullable().optional(),
  reportedScore: z.number().min(0).max(1).nullable().optional(),
  classification: z.string().nullable().optional(),
  providerConfidence: z.number().min(0).max(1).nullable().optional(),
  riskLevel: AuthenticityRiskLevelSchema,
  state: AuthenticityDetectorStateSchema,
  explanation: z.string().max(1000),
  evaluatedAt: z.string(),
});

export type AuthenticityFinding = z.infer<typeof AuthenticityFindingSchema>;

export const PerceptualMatchCandidateSchema = z.object({
  reportId: z.string().uuid(),
  reportCode: z.string(),
  phashDistance: z.number().int().min(0),
  similarityPercentage: z.number().min(0).max(100),
  geographicDistanceMeters: z.number().min(0).nullable().optional(),
  reasons: z.array(z.string()),
});

export type PerceptualMatchCandidate = z.infer<typeof PerceptualMatchCandidateSchema>;

export const DuplicateFindingSchema = z.object({
  exactMatchFound: z.boolean(),
  exactMatchReportId: z.string().uuid().nullable().optional(),
  exactMatchReportCode: z.string().nullable().optional(),
  perceptualMatches: z.array(PerceptualMatchCandidateSchema),
  evaluationState: z.enum(['EVALUATED', 'NO_CANDIDATES', 'INCONCLUSIVE', 'FAILED']),
});

export type DuplicateFinding = z.infer<typeof DuplicateFindingSchema>;

export const AuthenticitySignalSchema = z.object({
  signalName: z.string(),
  observedValue: z.union([z.string(), z.number(), z.boolean(), z.null()]),
  passed: z.boolean(),
  score: z.number().min(0).max(1), // contribution to heuristic risk
  explanation: z.string(),
  state: z.enum(['EVALUATED', 'UNAVAILABLE', 'NOT_APPLICABLE']),
});

export type AuthenticitySignal = z.infer<typeof AuthenticitySignalSchema>;

// ==========================================
// Aggregate AiAnalysis Interface & Record
// ==========================================

export interface AiAnalysis {
  id: string;
  reportId: string;
  jobId?: string | null;
  imageId?: string;
  streetlightDetected: boolean;
  faultCategory?: FaultCategory;
  faultConfidence: number; // 0.0 to 1.0
  severityScore: number;   // 0.0 to 1.0
  duplicateRisk: RiskLevel;
  duplicateOfReportId?: string;
  authenticityRisk: RiskLevel;
  authenticityScore: number; // 0.0 to 1.0
  authenticitySignals: AuthenticitySignal[];
  visualFindings: VisionFinding;
  authenticityFindings: AuthenticityFinding;
  duplicateFindings: DuplicateFinding;
  compositeRiskScore: number;
  compositeRiskLevel: RiskLevel;
  summaryResident: string;
  technicalNotesAdmin: string;
  reviewState: AiReviewState;
  reviewedBy?: string | null;
  reviewedByName?: string | null;
  reviewedAt?: string | null;
  reviewRemarks?: string | null;
  rawProviderResponse?: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface AiJobRecord {
  id: string;
  reportId: string;
  status: AiJobStatus;
  attemptCount: number;
  maxAttempts: number;
  nextRetryAt?: string | null;
  lockedAt?: string | null;
  lockedBy?: string | null;
  startedAt?: string | null;
  completedAt?: string | null;
  errorCategory?: string | null;
  errorMessage?: string | null;
  createdAt: string;
  updatedAt: string;
}

// Review Input Schema
export const ReviewAiAnalysisSchema = z.object({
  reviewState: z.enum([
    AiReviewState.CONFIRMED,
    AiReviewState.INCONCLUSIVE,
    AiReviewState.FURTHER_INSPECTION_REQUIRED,
    AiReviewState.REJECTED,
  ]),
  remarks: z.string().min(3, 'Review remarks must be at least 3 characters').max(1000),
});

export type ReviewAiAnalysisInput = z.infer<typeof ReviewAiAnalysisSchema>;

// Retry Input Schema
export const RetryAiAnalysisSchema = z.object({
  force: z.boolean().optional(),
  reason: z.string().max(500).optional(),
});

export type RetryAiAnalysisInput = z.infer<typeof RetryAiAnalysisSchema>;
