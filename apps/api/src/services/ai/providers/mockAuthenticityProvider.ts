import {
  AuthenticityFinding,
  AuthenticityRiskLevel,
  AuthenticityDetectorState,
} from '@streetlight-care/shared';
import { IAuthenticityProvider } from './types.js';
import { AiConfig } from '../aiConfig.js';

export class MockAuthenticityProvider implements IAuthenticityProvider {
  readonly name = 'mock-authenticity-v1';

  isConfigured(_config: AiConfig): boolean {
    return true; // Mock is always available locally
  }

  async evaluate(
    imageBuffer: Buffer,
    _mimeType: string,
    _config: AiConfig
  ): Promise<AuthenticityFinding> {
    const evaluatedAt = new Date().toISOString();

    if (!imageBuffer || imageBuffer.length < 20) {
      return {
        provider: this.name,
        model: 'heuristic-mock-detector',
        reportedScore: null,
        classification: 'CORRUPTED_PAYLOAD',
        providerConfidence: null,
        riskLevel: AuthenticityRiskLevel.INCONCLUSIVE,
        state: AuthenticityDetectorState.FAILED,
        explanation: 'Image byte stream too small or corrupted for artifact evaluation.',
        evaluatedAt,
      };
    }

    // Default mock evaluation: genuine photo baseline
    const mockScore = 0.08; // low AI generation probability (8%)

    return {
      provider: this.name,
      model: 'heuristic-mock-detector',
      reportedScore: mockScore,
      classification: 'NATURAL_CAPTURE',
      providerConfidence: 0.92,
      riskLevel: AuthenticityRiskLevel.LOW_RISK,
      state: AuthenticityDetectorState.SUCCESS,
      explanation:
        'Image exhibits natural optical grain, natural sensor noise distribution, and consistent lighting geometry without synthetic GAN/diffusion generative signatures.',
      evaluatedAt,
    };
  }
}
