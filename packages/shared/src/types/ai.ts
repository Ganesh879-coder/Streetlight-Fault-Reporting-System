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

export enum AiAssessmentOutcome {
  LIKELY_RELEVANT = 'LIKELY_RELEVANT',
  NEEDS_MANUAL_REVIEW = 'NEEDS_MANUAL_REVIEW',
  POSSIBLE_DUPLICATE = 'POSSIBLE_DUPLICATE',
  INSUFFICIENT_EVIDENCE = 'INSUFFICIENT_EVIDENCE',
  POSSIBLE_VISIBLE_HAZARD = 'POSSIBLE_VISIBLE_HAZARD',
  ANALYSIS_UNAVAILABLE = 'ANALYSIS_UNAVAILABLE',
}

export const AiAssessmentOutcomeSchema = z.nativeEnum(AiAssessmentOutcome);

export enum AiFeedbackCategory {
  CORRECT_PREDICTION = 'CORRECT_PREDICTION',
  INCORRECT_PREDICTION = 'INCORRECT_PREDICTION',
  INCORRECT_CATEGORY = 'INCORRECT_CATEGORY',
  MISSED_VISIBLE_FAULT = 'MISSED_VISIBLE_FAULT',
  FALSE_DUPLICATE_MATCH = 'FALSE_DUPLICATE_MATCH',
  INSUFFICIENT_EVIDENCE = 'INSUFFICIENT_EVIDENCE',
  INCORRECT_OBJECT_DETECTION = 'INCORRECT_OBJECT_DETECTION',
  MODEL_UNAVAILABLE_MANUAL = 'MODEL_UNAVAILABLE_MANUAL',
}

export const AiFeedbackCategorySchema = z.nativeEnum(AiFeedbackCategory);

// ==========================================
// Phase 6 Quality & Detection Schemas
// ==========================================

export const ImageQualityAssessmentSchema = z.object({
  qualityScore: z.number().min(0).max(1),
  widthPx: z.number().int().min(0),
  heightPx: z.number().int().min(0),
  format: z.string().max(40),
  brightnessMean: z.number().min(0).max(255),
  brightnessLevel: z.enum(['PITCH_BLACK', 'DARK_NIGHT', 'NORMAL', 'OVEREXPOSED']),
  blurScore: z.number().min(0),
  blurLevel: z.enum(['SHARP', 'ACCEPTABLE', 'BLURRY']),
  compressionScore: z.number().min(0).max(1),
  isLegitimateNightScene: z.boolean(),
  suitableForAnalysis: z.boolean(),
  warnings: z.array(z.string().max(300)),
  additionalEvidenceRecommended: z.boolean(),
});

export type ImageQualityAssessment = z.infer<typeof ImageQualityAssessmentSchema>;

export const DetectedObjectBoxSchema = z.object({
  className: z.string().max(100),
  canonicalCategory: z.string().max(100),
  bbox: z.object({
    x: z.number().min(0).max(1),
    y: z.number().min(0).max(1),
    width: z.number().min(0).max(1),
    height: z.number().min(0).max(1),
    xMinPx: z.number().min(0),
    yMinPx: z.number().min(0),
    xMaxPx: z.number().min(0),
    yMaxPx: z.number().min(0),
  }),
  score: z.number().min(0).max(1),
  modelName: z.string().max(120),
  modelVersion: z.string().max(100),
  isExactStreetlightClass: z.boolean().default(false),
});

export type DetectedObjectBox = z.infer<typeof DetectedObjectBoxSchema>;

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
  modelVersion: z.string().max(100).optional(),
  inferenceDurationMs: z.number().min(0).optional(),
  qualityAssessment: ImageQualityAssessmentSchema.optional(),
  detectedObjects: z.array(DetectedObjectBoxSchema).optional(),
  unsupportedClasses: z.array(z.string()).optional(),
  predictedOutcomeClass: z.string().max(60).optional(),
  assessmentOutcome: AiAssessmentOutcomeSchema.optional(),
  uncertaintyReasons: z.array(z.string().max(400)).optional(),
  recommendedAction: z.string().max(400).optional(),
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
  matchingAssetPoleNumber: z.string().nullable().optional(),
  sameAssetActiveCount: z.number().int().min(0).optional(),
  sameAssetRecentReportIds: z.array(z.string().uuid()).optional(),
  likelyRepeatedFaultNotDuplicate: z.boolean().optional(),
  assessmentReasons: z.array(z.string()).optional(),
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
  providerName?: string;
  modelName?: string | null;
  modelVersion?: string | null;
  analysisStatus?: string;
  assessmentOutcome?: AiAssessmentOutcome | string | null;
  qualityMetrics?: ImageQualityAssessment | Record<string, unknown> | null;
  detectedObjects?: DetectedObjectBox[];
  predictedClass?: string | null;
  uncertaintyReasons?: string[];
  recommendedAction?: string | null;
  processingDurationMs?: number | null;
  errorInfo?: string | null;
  feedbackCategory?: AiFeedbackCategory | string | null;
  correctedFaultCategory?: FaultCategory | null;
  isMockBaseline?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AiAnalyticsSummary {
  totalAnalyses: number;
  successfulAnalyses: number;
  failedAnalyses: number;
  pendingJobs: number;
  manualReviewCases: number;
  possibleDuplicates: number;
  adminAgreementCount: number;
  adminCorrectionCount: number;
  avgProcessingDurationMs: number | null;
  modelDistribution: Array<{ modelName: string; modelVersion: string; count: number; isMock: boolean }>;
  feedbackBreakdown: Array<{ feedbackCategory: string; count: number }>;
  realInferenceCount: number;
  mockBaselineCount: number;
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
  feedbackCategory: AiFeedbackCategorySchema.optional(),
  correctedCategory: FaultCategorySchema.optional(),
  overridePrediction: z.boolean().optional(),
});

export type ReviewAiAnalysisInput = z.infer<typeof ReviewAiAnalysisSchema>;

// Retry Input Schema
export const RetryAiAnalysisSchema = z.object({
  force: z.boolean().optional(),
  reason: z.string().max(500).optional(),
});

export type RetryAiAnalysisInput = z.infer<typeof RetryAiAnalysisSchema>;
