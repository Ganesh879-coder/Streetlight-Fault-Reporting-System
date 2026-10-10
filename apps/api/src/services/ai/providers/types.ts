import { VisionFinding, AuthenticityFinding, FaultCategory } from '@streetlight-care/shared';
import { AiConfig } from '../aiConfig.js';

export interface VisionAnalysisContext {
  category?: FaultCategory;
  description?: string;
  reportCode?: string;
}

export interface IVisionProvider {
  readonly name: string;
  isConfigured(config: AiConfig): boolean;
  analyze(
    imageBuffer: Buffer,
    mimeType: string,
    config: AiConfig,
    context?: VisionAnalysisContext
  ): Promise<VisionFinding>;
}

export interface IAuthenticityProvider {
  readonly name: string;
  isConfigured(config: AiConfig): boolean;
  evaluate(
    imageBuffer: Buffer,
    mimeType: string,
    config: AiConfig
  ): Promise<AuthenticityFinding>;
}
