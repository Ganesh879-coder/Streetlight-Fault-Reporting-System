import {
  VisionFinding,
  StreetlightPresence,
  VisualSeverity,
  VisionAnalysisState,
  FaultCategory,
  VisionFindingSchema,
} from '@streetlight-care/shared';
import { IVisionProvider, VisionAnalysisContext } from './types.js';
import { AiConfig } from '../aiConfig.js';

export class OpenAiVisionProvider implements IVisionProvider {
  readonly name = 'openai';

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

    if (!config.externalProcessingEnabled) {
      return {
        streetlightPresent: StreetlightPresence.UNCERTAIN,
        visibleCategories: [],
        observations: ['External AI processing is disabled by municipal policy.'],
        confidence: null,
        visualSeverity: VisualSeverity.UNKNOWN,
        suitableForAnalysis: false,
        limitations: ['External image transmission disabled by configuration.'],
        provider: this.name,
        model: config.visionModel || 'gpt-4o-mini',
        analyzedAt,
        state: VisionAnalysisState.NOT_CONFIGURED,
        errorDetails: 'External processing disabled',
      };
    }

    if (!config.visionApiKey) {
      return {
        streetlightPresent: StreetlightPresence.UNCERTAIN,
        visibleCategories: [],
        observations: ['OpenAI Vision API key is not configured on the server.'],
        confidence: null,
        visualSeverity: VisualSeverity.UNKNOWN,
        suitableForAnalysis: false,
        limitations: ['Provider API key missing.'],
        provider: this.name,
        model: config.visionModel || 'gpt-4o-mini',
        analyzedAt,
        state: VisionAnalysisState.NOT_CONFIGURED,
        errorDetails: 'Missing API key',
      };
    }

    const base64Data = imageBuffer.toString('base64');
    const dataUrl = `data:${mimeType};base64,${base64Data}`;
    const model = config.visionModel || 'gpt-4o-mini';

    const systemPrompt = `You are a municipal streetlight infrastructure analysis assistant for Macche, Belagavi.
Analyze the provided photograph of a public streetlight fixture and return ONLY valid JSON matching this structure:
{
  "streetlightPresent": "YES" | "NO" | "UNCERTAIN",
  "visibleCategories": ["OUTAGE" | "FLICKERING" | "BROKEN_FIXTURE" | "DAY_BURNING" | "EXPOSED_WIRING" | "POLE_DAMAGE" | "OTHER"],
  "observations": ["short factual observation 1", "short factual observation 2"],
  "confidence": 0.0 to 1.0 or null,
  "visualSeverity": "LOW" | "MEDIUM" | "HIGH" | "UNKNOWN",
  "suitableForAnalysis": true | false,
  "limitations": ["technical limitation 1"]
}
CRITICAL DOMAIN RULES:
1. If the reported issue is OUTAGE or FLICKERING, observe whether the physical fixture is present, but explicitly state in limitations: "A single still photograph cannot prove functional power outage or intermittent flickering at night. Physical electrical inspection is required."
2. Exposed ground-level wires or tilted poles must be marked as HIGH visual severity.
3. Be strictly factual. Do not fabricate certainty where lighting or angle is ambiguous.`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), config.timeoutMs);

    try {
      const response = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${config.visionApiKey}`,
        },
        body: JSON.stringify({
          model,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: systemPrompt },
            {
              role: 'user',
              content: [
                {
                  type: 'text',
                  text: `Reported category: ${context?.category || 'Not specified'}. Resident note: ${context?.description || 'None'}. Inspect this streetlight image.`,
                },
                {
                  type: 'image_url',
                  image_url: { url: dataUrl, detail: 'low' },
                },
              ],
            },
          ],
          max_tokens: 600,
          temperature: 0.1,
        }),
        signal: controller.signal,
      });

      clearTimeout(timer);

      if (!response.ok) {
        const errorText = await response.text();
        return {
          streetlightPresent: StreetlightPresence.UNCERTAIN,
          visibleCategories: [],
          observations: ['Vision API returned an error response.'],
          confidence: null,
          visualSeverity: VisualSeverity.UNKNOWN,
          suitableForAnalysis: false,
          limitations: ['Provider HTTP request failed.'],
          provider: this.name,
          model,
          analyzedAt,
          state: VisionAnalysisState.FAILED,
          errorDetails: `OpenAI API HTTP ${response.status}: ${errorText.slice(0, 150)}`,
        };
      }

      const jsonResponse: any = await response.json();
      const content = jsonResponse.choices?.[0]?.message?.content;
      if (!content) {
        throw new Error('Empty response content from OpenAI Vision');
      }

      const parsedRaw = JSON.parse(content);
      const parsed = VisionFindingSchema.parse({
        streetlightPresent: parsedRaw.streetlightPresent || StreetlightPresence.UNCERTAIN,
        visibleCategories: Array.isArray(parsedRaw.visibleCategories) ? parsedRaw.visibleCategories : [],
        observations: Array.isArray(parsedRaw.observations) ? parsedRaw.observations : ['Visual review completed.'],
        confidence: typeof parsedRaw.confidence === 'number' ? parsedRaw.confidence : null,
        visualSeverity: parsedRaw.visualSeverity || VisualSeverity.UNKNOWN,
        suitableForAnalysis: Boolean(parsedRaw.suitableForAnalysis),
        limitations: Array.isArray(parsedRaw.limitations)
          ? parsedRaw.limitations
          : ['Automated suggestion requiring municipal inspection.'],
        provider: this.name,
        model,
        analyzedAt,
        state: VisionAnalysisState.SUCCESS,
        errorDetails: null,
      });

      return parsed;
    } catch (err: any) {
      clearTimeout(timer);
      const isTimeout = err.name === 'AbortError';
      return {
        streetlightPresent: StreetlightPresence.UNCERTAIN,
        visibleCategories: [],
        observations: ['Vision analysis could not complete.'],
        confidence: null,
        visualSeverity: VisualSeverity.UNKNOWN,
        suitableForAnalysis: false,
        limitations: [isTimeout ? 'Request timed out.' : 'API connection error.'],
        provider: this.name,
        model,
        analyzedAt,
        state: isTimeout ? VisionAnalysisState.UNAVAILABLE : VisionAnalysisState.FAILED,
        errorDetails: isTimeout ? 'Analysis timed out' : 'Vision provider connection failure',
      };
    }
  }
}
