import {
  VisionFinding,
  StreetlightPresence,
  VisualSeverity,
  VisionAnalysisState,
  VisionFindingSchema,
  AiAssessmentOutcome,
} from '@streetlight-care/shared';
import { AiConfig, getAiConfig } from '../aiConfig.js';
import { IVisionProvider, VisionAnalysisContext } from '../providers/types.js';
import { MockVisionProvider } from '../providers/mockVisionProvider.js';
import { OpenAiVisionProvider } from '../providers/openAiVisionProvider.js';
import { GeminiVisionProvider } from '../providers/geminiVisionProvider.js';
import { LocalPythonVisionProvider } from '../providers/localPythonVisionProvider.js';

export class VisionService {
  private providers: Map<string, IVisionProvider> = new Map();

  constructor() {
    this.registerProvider(new MockVisionProvider());
    this.registerProvider(new OpenAiVisionProvider());
    this.registerProvider(new GeminiVisionProvider());
    this.registerProvider(new LocalPythonVisionProvider());
  }

  registerProvider(provider: IVisionProvider) {
    this.providers.set(provider.name, provider);
  }

  getProvider(name: string): IVisionProvider {
    return this.providers.get(name) || this.providers.get('mock-vision-v1')!;
  }

  async analyzeStreetlight(
    imageBuffer: Buffer,
    mimeType: string,
    context?: VisionAnalysisContext,
    overrideConfig?: AiConfig
  ): Promise<VisionFinding> {
    const config = overrideConfig || getAiConfig();
    const analyzedAt = new Date().toISOString();

    if (config.providerMode === 'DISABLED' || config.visionProvider === 'none') {
      return {
        streetlightPresent: StreetlightPresence.UNCERTAIN,
        visibleCategories: [],
        observations: ['Vision analysis is disabled by server configuration.'],
        confidence: null,
        visualSeverity: VisualSeverity.UNKNOWN,
        suitableForAnalysis: false,
        limitations: ['Provider set to DISABLED / none.'],
        provider: 'none',
        model: 'none',
        analyzedAt,
        state: VisionAnalysisState.NOT_CONFIGURED,
        errorDetails: 'Vision provider disabled',
        assessmentOutcome: AiAssessmentOutcome.ANALYSIS_UNAVAILABLE,
        predictedOutcomeClass: 'UNKNOWN',
        recommendedAction: 'MANUAL_VERIFICATION',
      };
    }

    const providerKey =
      config.providerMode === 'REAL_LOCAL' || config.visionProvider === 'real_local'
        ? 'real-local-onnx-cv-v1'
        : config.visionProvider === 'openai'
        ? 'openai'
        : config.visionProvider === 'gemini'
        ? 'gemini'
        : 'mock-vision-v1';

    const provider = this.getProvider(providerKey);

    try {
      const rawResult = await provider.analyze(imageBuffer, mimeType, config, context);
      return VisionFindingSchema.parse(rawResult);
    } catch (_err: any) {
      return {
        streetlightPresent: StreetlightPresence.UNCERTAIN,
        visibleCategories: [],
        observations: ['Failed to execute vision model cleanly.'],
        confidence: null,
        visualSeverity: VisualSeverity.UNKNOWN,
        suitableForAnalysis: false,
        limitations: ['Unexpected error during visual feature extraction; falling back to manual review.'],
        provider: provider.name,
        model: config.visionModel || 'unknown',
        analyzedAt,
        state: VisionAnalysisState.FAILED,
        errorDetails: 'Internal vision pipeline error',
        assessmentOutcome: AiAssessmentOutcome.ANALYSIS_UNAVAILABLE,
        predictedOutcomeClass: 'UNKNOWN',
        recommendedAction: 'MANUAL_VERIFICATION',
      };
    }
  }
}

export const visionService = new VisionService();
