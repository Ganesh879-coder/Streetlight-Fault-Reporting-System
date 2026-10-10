import {
  VisionFinding,
  StreetlightPresence,
  VisualSeverity,
  VisionAnalysisState,
  VisionFindingSchema,
} from '@streetlight-care/shared';
import { AiConfig, getAiConfig } from '../aiConfig.js';
import { IVisionProvider, VisionAnalysisContext } from '../providers/types.js';
import { MockVisionProvider } from '../providers/mockVisionProvider.js';
import { OpenAiVisionProvider } from '../providers/openAiVisionProvider.js';
import { GeminiVisionProvider } from '../providers/geminiVisionProvider.js';

export class VisionService {
  private providers: Map<string, IVisionProvider> = new Map();

  constructor() {
    this.registerProvider(new MockVisionProvider());
    this.registerProvider(new OpenAiVisionProvider());
    this.registerProvider(new GeminiVisionProvider());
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

    if (config.visionProvider === 'none') {
      return {
        streetlightPresent: StreetlightPresence.UNCERTAIN,
        visibleCategories: [],
        observations: ['Vision analysis is disabled by server configuration.'],
        confidence: null,
        visualSeverity: VisualSeverity.UNKNOWN,
        suitableForAnalysis: false,
        limitations: ['Provider set to none.'],
        provider: 'none',
        model: 'none',
        analyzedAt,
        state: VisionAnalysisState.NOT_CONFIGURED,
        errorDetails: 'Vision provider disabled',
      };
    }

    const provider = this.getProvider(
      config.visionProvider === 'openai'
        ? 'openai'
        : config.visionProvider === 'gemini'
        ? 'gemini'
        : 'mock-vision-v1'
    );

    try {
      const rawResult = await provider.analyze(imageBuffer, mimeType, config, context);
      return VisionFindingSchema.parse(rawResult);
    } catch (err: any) {
      return {
        streetlightPresent: StreetlightPresence.UNCERTAIN,
        visibleCategories: [],
        observations: ['Failed to execute vision model.'],
        confidence: null,
        visualSeverity: VisualSeverity.UNKNOWN,
        suitableForAnalysis: false,
        limitations: ['Unexpected error during visual feature extraction.'],
        provider: provider.name,
        model: config.visionModel || 'unknown',
        analyzedAt,
        state: VisionAnalysisState.FAILED,
        errorDetails: 'Internal vision pipeline error',
      };
    }
  }
}

export const visionService = new VisionService();
