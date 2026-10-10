import {
  AuthenticityFinding,
  AuthenticityRiskLevel,
  AuthenticityDetectorState,
  DEFAULT_AI_CONFIG,
} from '@streetlight-care/shared';
import { IAuthenticityProvider } from './types.js';
import { AiConfig } from '../aiConfig.js';

export class SightengineAuthenticityProvider implements IAuthenticityProvider {
  readonly name = 'sightengine';

  isConfigured(config: AiConfig): boolean {
    return Boolean(
      config.sightengineApiUser &&
      config.sightengineApiSecret &&
      config.externalProcessingEnabled
    );
  }

  async evaluate(
    imageBuffer: Buffer,
    mimeType: string,
    config: AiConfig
  ): Promise<AuthenticityFinding> {
    const evaluatedAt = new Date().toISOString();

    if (!config.externalProcessingEnabled) {
      return {
        provider: this.name,
        model: 'genai-detector-v1',
        reportedScore: null,
        classification: null,
        providerConfidence: null,
        riskLevel: AuthenticityRiskLevel.NOT_CONFIGURED,
        state: AuthenticityDetectorState.NOT_CONFIGURED,
        explanation: 'External AI authenticity detection is disabled by municipal configuration.',
        evaluatedAt,
      };
    }

    if (!config.sightengineApiUser || !config.sightengineApiSecret) {
      return {
        provider: this.name,
        model: 'genai-detector-v1',
        reportedScore: null,
        classification: null,
        providerConfidence: null,
        riskLevel: AuthenticityRiskLevel.NOT_CONFIGURED,
        state: AuthenticityDetectorState.NOT_CONFIGURED,
        explanation: 'Sightengine API credentials are not configured on the server.',
        evaluatedAt,
      };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), config.timeoutMs);

    try {
      // Build multipart request to official Sightengine API
      const boundary = `----SightengineFormBoundary${Date.now()}`;
      const ext = mimeType.includes('png') ? 'png' : 'jpg';

      let body = `--${boundary}\r\n`;
      body += `Content-Disposition: form-data; name="models"\r\n\r\ngenai\r\n`;
      body += `--${boundary}\r\n`;
      body += `Content-Disposition: form-data; name="api_user"\r\n\r\n${config.sightengineApiUser}\r\n`;
      body += `--${boundary}\r\n`;
      body += `Content-Disposition: form-data; name="api_secret"\r\n\r\n${config.sightengineApiSecret}\r\n`;
      body += `--${boundary}\r\n`;
      body += `Content-Disposition: form-data; name="media"; filename="evidence.${ext}"\r\nContent-Type: ${mimeType}\r\n\r\n`;

      const bodyBuffer = Buffer.concat([
        Buffer.from(body, 'utf-8'),
        imageBuffer,
        Buffer.from(`\r\n--${boundary}--\r\n`, 'utf-8'),
      ]);

      const res = await fetch('https://api.sightengine.com/1.0/check.json', {
        method: 'POST',
        headers: {
          'Content-Type': `multipart/form-data; boundary=${boundary}`,
        },
        body: bodyBuffer,
        signal: controller.signal,
      });

      clearTimeout(timer);

      if (!res.ok) {
        return {
          provider: this.name,
          model: 'genai-detector-v1',
          reportedScore: null,
          classification: 'HTTP_ERROR',
          providerConfidence: null,
          riskLevel: AuthenticityRiskLevel.FAILED,
          state: AuthenticityDetectorState.FAILED,
          explanation: `Sightengine API returned HTTP ${res.status}.`,
          evaluatedAt,
        };
      }

      const json: any = await res.json();
      if (json.status !== 'success') {
        const errorMsg = json.error?.message || 'Unknown provider error';
        return {
          provider: this.name,
          model: 'genai-detector-v1',
          reportedScore: null,
          classification: 'PROVIDER_ERROR',
          providerConfidence: null,
          riskLevel: AuthenticityRiskLevel.FAILED,
          state: AuthenticityDetectorState.FAILED,
          explanation: `Sightengine reported error: ${errorMsg}`,
          evaluatedAt,
        };
      }

      // Sightengine official genai payload: { type: { ai_generated: 0.12 } }
      const aiScore =
        typeof json.type?.ai_generated === 'number'
          ? json.type.ai_generated
          : null;

      let riskLevel = AuthenticityRiskLevel.INCONCLUSIVE;
      let explanation = 'Authenticity assessment completed.';

      if (aiScore !== null) {
        if (aiScore <= DEFAULT_AI_CONFIG.PROVISIONAL_AUTHENTICITY_THRESHOLDS.LOW_RISK_MAX) {
          riskLevel = AuthenticityRiskLevel.LOW_RISK;
          explanation = `Sightengine reported AI generation score of ${(aiScore * 100).toFixed(1)}% (Low Risk). Image exhibits natural photographic characteristics.`;
        } else if (aiScore <= DEFAULT_AI_CONFIG.PROVISIONAL_AUTHENTICITY_THRESHOLDS.MEDIUM_RISK_MAX) {
          riskLevel = AuthenticityRiskLevel.MEDIUM_RISK;
          explanation = `Sightengine reported AI generation score of ${(aiScore * 100).toFixed(1)}% (Medium Risk). Provisional threshold suggests administrator visual inspection.`;
        } else {
          riskLevel = AuthenticityRiskLevel.HIGH_RISK;
          explanation = `Sightengine reported elevated AI generation score of ${(aiScore * 100).toFixed(1)}% (High Risk). Potential synthetic generation artifacts flagged.`;
        }
      }

      return {
        provider: this.name,
        model: 'genai-detector-v1',
        reportedScore: aiScore,
        classification: aiScore !== null && aiScore > 0.5 ? 'AI_GENERATED_SUSPECT' : 'NATURAL_CAPTURE',
        providerConfidence: null,
        riskLevel,
        state: AuthenticityDetectorState.SUCCESS,
        explanation,
        evaluatedAt,
      };
    } catch (err: any) {
      clearTimeout(timer);
      const isTimeout = err.name === 'AbortError';
      return {
        provider: this.name,
        model: 'genai-detector-v1',
        reportedScore: null,
        classification: isTimeout ? 'TIMEOUT' : 'CONNECTION_ERROR',
        providerConfidence: null,
        riskLevel: AuthenticityRiskLevel.FAILED,
        state: isTimeout ? AuthenticityDetectorState.UNAVAILABLE : AuthenticityDetectorState.FAILED,
        explanation: isTimeout
          ? 'Sightengine request timed out after configured duration.'
          : 'Failed to communicate with Sightengine API.',
        evaluatedAt,
      };
    }
  }
}
