import {
  VisionFinding,
  StreetlightPresence,
  VisualSeverity,
  VisionAnalysisState,
  VisionFindingSchema,
} from '@streetlight-care/shared';
import { IVisionProvider, VisionAnalysisContext } from './types.js';
import { AiConfig } from '../aiConfig.js';

export class GeminiVisionProvider implements IVisionProvider {
  readonly name = 'gemini';

  isConfigured(config: AiConfig): boolean {
    return Boolean(config.visionApiKey && config.externalProcessingEnabled);
  }

  async analyze(
    imageBuffer: Buffer,
    mimeType: string,
    config: AiConfig,
    context?: VisionAnalysisContext
  ): Promise<VisionFinding> {
    const analyzedAt = new Date().toISOString();
    const model = config.visionModel || 'gemini-1.5-flash';

    if (!config.externalProcessingEnabled) {
      return {
        streetlightPresent: StreetlightPresence.UNCERTAIN,
        visibleCategories: [],
        observations: ['External AI processing is disabled by municipal policy.'],
        confidence: null,
        visualSeverity: VisualSeverity.UNKNOWN,
        suitableForAnalysis: false,
        limitations: ['External image transmission disabled.'],
        provider: this.name,
        model,
        analyzedAt,
        state: VisionAnalysisState.NOT_CONFIGURED,
        errorDetails: 'External processing disabled',
      };
    }

    if (!config.visionApiKey) {
      return {
        streetlightPresent: StreetlightPresence.UNCERTAIN,
        visibleCategories: [],
        observations: ['Gemini API key is not configured on the server.'],
        confidence: null,
        visualSeverity: VisualSeverity.UNKNOWN,
        suitableForAnalysis: false,
        limitations: ['Provider API key missing.'],
        provider: this.name,
        model,
        analyzedAt,
        state: VisionAnalysisState.NOT_CONFIGURED,
        errorDetails: 'Missing API key',
      };
    }

    const base64Data = imageBuffer.toString('base64');
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${config.visionApiKey}`;

    const promptText = `Analyze this streetlight image in Macche, Belagavi. Category reported: ${context?.category || 'General'}. Description: ${context?.description || 'None'}.
Return strictly a JSON object:
{
  "streetlightPresent": "YES" | "NO" | "UNCERTAIN",
  "visibleCategories": ["OUTAGE" | "FLICKERING" | "BROKEN_FIXTURE" | "DAY_BURNING" | "EXPOSED_WIRING" | "POLE_DAMAGE" | "OTHER"],
  "observations": ["factual observation 1", "factual observation 2"],
  "confidence": number between 0 and 1 or null,
  "visualSeverity": "LOW" | "MEDIUM" | "HIGH" | "UNKNOWN",
  "suitableForAnalysis": boolean,
  "limitations": ["limitation note"]
}`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), config.timeoutMs);

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: promptText },
                {
                  inline_data: {
                    mime_type: mimeType,
                    data: base64Data,
                  },
                },
              ],
            },
          ],
          generationConfig: {
            response_mime_type: 'application/json',
            temperature: 0.1,
          },
        }),
        signal: controller.signal,
      });

      clearTimeout(timer);

      if (!response.ok) {
        return {
          streetlightPresent: StreetlightPresence.UNCERTAIN,
          visibleCategories: [],
          observations: ['Gemini Vision API returned an error.'],
          confidence: null,
          visualSeverity: VisualSeverity.UNKNOWN,
          suitableForAnalysis: false,
          limitations: ['Provider HTTP request failed.'],
          provider: this.name,
          model,
          analyzedAt,
          state: VisionAnalysisState.FAILED,
          errorDetails: `Gemini API HTTP ${response.status}`,
        };
      }

      const data: any = await response.json();
      const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!rawText) throw new Error('Empty response from Gemini');

      const parsedRaw = JSON.parse(rawText);
      return VisionFindingSchema.parse({
        streetlightPresent: parsedRaw.streetlightPresent || StreetlightPresence.UNCERTAIN,
        visibleCategories: Array.isArray(parsedRaw.visibleCategories) ? parsedRaw.visibleCategories : [],
        observations: Array.isArray(parsedRaw.observations) ? parsedRaw.observations : ['Visual inspection done.'],
        confidence: typeof parsedRaw.confidence === 'number' ? parsedRaw.confidence : null,
        visualSeverity: parsedRaw.visualSeverity || VisualSeverity.UNKNOWN,
        suitableForAnalysis: Boolean(parsedRaw.suitableForAnalysis),
        limitations: Array.isArray(parsedRaw.limitations)
          ? parsedRaw.limitations
          : ['Automated advisory check.'],
        provider: this.name,
        model,
        analyzedAt,
        state: VisionAnalysisState.SUCCESS,
        errorDetails: null,
      });
    } catch (err: any) {
      clearTimeout(timer);
      const isTimeout = err.name === 'AbortError';
      return {
        streetlightPresent: StreetlightPresence.UNCERTAIN,
        visibleCategories: [],
        observations: ['Gemini vision analysis failed.'],
        confidence: null,
        visualSeverity: VisualSeverity.UNKNOWN,
        suitableForAnalysis: false,
        limitations: [isTimeout ? 'Request timed out.' : 'API connection error.'],
        provider: this.name,
        model,
        analyzedAt,
        state: isTimeout ? VisionAnalysisState.UNAVAILABLE : VisionAnalysisState.FAILED,
        errorDetails: isTimeout ? 'Analysis timed out' : 'Gemini provider failure',
      };
    }
  }
}
