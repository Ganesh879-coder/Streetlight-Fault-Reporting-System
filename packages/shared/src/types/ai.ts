import { z } from 'zod';
import { FaultCategory } from './report.js';

export enum RiskLevel {
  LOW = 'LOW',
  MEDIUM = 'MEDIUM',
  HIGH = 'HIGH',
}

export const RiskLevelSchema = z.nativeEnum(RiskLevel);

export interface AuthenticitySignal {
  signalName: string;
  passed: boolean;
  score: number; // 0.0 to 1.0 (higher = higher suspicion)
  description: string;
}

export interface AiAnalysis {
  id: string;
  reportId: string;
  imageId?: string;
  streetlightDetected: boolean;
  faultCategory?: FaultCategory;
  faultConfidence: number; // 0.0 to 1.0
  severityScore: number;   // 0.0 to 1.0
  duplicateRisk: RiskLevel;
  duplicateOfReportId?: string;
  authenticityRisk: RiskLevel;
  authenticityScore: number; // 0.0 to 1.0 (composite suspicion score)
  authenticitySignals: AuthenticitySignal[];
  summaryResident: string;
  technicalNotesAdmin: string;
  rawProviderResponse?: Record<string, unknown>;
  createdAt: string;
}
