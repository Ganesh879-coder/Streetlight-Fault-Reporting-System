import {
  VisionFinding,
  StreetlightPresence,
  VisualSeverity,
  VisionAnalysisState,
  FaultCategory,
  AiAssessmentOutcome,
  ImageQualityAssessment,
} from '@streetlight-care/shared';
import { IVisionProvider, VisionAnalysisContext } from './types.js';
import { AiConfig } from '../aiConfig.js';

const VALID_FAULT_CATEGORIES = new Set<string>(Object.values(FaultCategory));

function mapQualityResponse(q: any): ImageQualityAssessment | undefined {
  if (!q) return undefined;
  return {
    qualityScore: Number(q.quality_score ?? 0),
    widthPx: Number(q.width_px ?? 0),
    heightPx: Number(q.height_px ?? 0),
    format: String(q.format ?? 'UNKNOWN'),
    brightnessMean: Number(q.brightness_mean ?? 0),
    brightnessLevel: q.brightness_level || 'NORMAL',
    blurScore: Number(q.blur_score ?? 0),
    blurLevel: q.blur_level || 'ACCEPTABLE',
    compressionScore: Number(q.compression_score ?? 0),
    isLegitimateNightScene: Boolean(q.is_legitimate_night_scene),
    suitableForAnalysis: Boolean(q.suitable_for_analysis),
    warnings: Array.isArray(q.warnings) ? q.warnings.map(String) : [],
    additionalEvidenceRecommended: Boolean(q.additional_evidence_recommended),
  };
}

export class LocalPythonVisionProvider implements IVisionProvider {
  readonly name = 'real-local-onnx-cv-v1';

  isConfigured(config: AiConfig): boolean {
    return config.providerMode === 'REAL_LOCAL' && Boolean(config.aiServiceUrl);
  }

  async analyze(
    imageBuffer: Buffer,
    mimeType: string,
    config: AiConfig,
    context?: VisionAnalysisContext
  ): Promise<VisionFinding> {
    const analyzedAt = new Date().toISOString();

    const form = new FormData();
    const ext = mimeType.includes('jpeg') || mimeType.includes('jpg') ? 'jpg' : mimeType.includes('webp') ? 'webp' : 'png';
    const blob = new Blob([new Uint8Array(imageBuffer)], { type: mimeType || 'image/png' });
    form.append('image', blob, `evidence.${ext}`);
    if (context?.category) form.append('reported_category', context.category);
    if (context?.description) form.append('description', context.description);

    const headers: Record<string, string> = {};
    if (config.aiServiceToken) {
      headers['X-AI-Service-Token'] = config.aiServiceToken;
    }

    let response: Response;
    try {
      response = await fetch(`${config.aiServiceUrl}/analyze`, {
        method: 'POST',
        headers,
        body: form,
        signal: AbortSignal.timeout(config.timeoutMs),
      });
    } catch (err: any) {
      const reason =
        err?.name === 'TimeoutError' || err?.name === 'AbortError'
          ? `Local AI inference timed out after ${config.timeoutMs}ms.`
          : 'Local Python AI service is offline or unreachable.';

      return {
        streetlightPresent: StreetlightPresence.UNCERTAIN,
        visibleCategories: [],
        observations: [reason, 'Manual administrator verification is required because automated inference did not run.'],
        confidence: null,
        visualSeverity: VisualSeverity.UNKNOWN,
        suitableForAnalysis: false,
        limitations: ['Real local AI inference was unavailable; no fabricated predictions were substituted.'],
        provider: this.name,
        model: config.visionModel,
        analyzedAt,
        state: VisionAnalysisState.UNAVAILABLE,
        errorDetails: reason,
        assessmentOutcome: AiAssessmentOutcome.ANALYSIS_UNAVAILABLE,
        predictedOutcomeClass: 'UNKNOWN',
        recommendedAction: 'MANUAL_VERIFICATION',
        uncertaintyReasons: [reason],
      };
    }

    const payload: any = await response.json().catch(() => null);
    if (!response.ok || !payload) {
      const errMsg = payload?.error?.message || payload?.detail || `AI service returned HTTP ${response.status}`;
      return {
        streetlightPresent: StreetlightPresence.UNCERTAIN,
        visibleCategories: [],
        observations: ['Image failed validation or processing inside local AI service.'],
        confidence: null,
        visualSeverity: VisualSeverity.UNKNOWN,
        suitableForAnalysis: false,
        limitations: [errMsg],
        provider: this.name,
        model: config.visionModel,
        analyzedAt,
        state: response.status >= 400 && response.status < 500 ? VisionAnalysisState.NOT_SUITABLE : VisionAnalysisState.FAILED,
        errorDetails: errMsg,
        assessmentOutcome:
          response.status >= 400 && response.status < 500
            ? AiAssessmentOutcome.INSUFFICIENT_EVIDENCE
            : AiAssessmentOutcome.ANALYSIS_UNAVAILABLE,
        predictedOutcomeClass: 'INSUFFICIENT_EVIDENCE',
        recommendedAction: 'REQUEST_ADDITIONAL_EVIDENCE',
        uncertaintyReasons: [errMsg],
      };
    }

    const visibleCategories: FaultCategory[] = (Array.isArray(payload.visible_categories) ? payload.visible_categories : [])
      .filter((c: string) => VALID_FAULT_CATEGORIES.has(c)) as FaultCategory[];

    const detectedObjects = Array.isArray(payload.detected_objects)
      ? payload.detected_objects.map((d: any) => ({
          className: String(d.class_name),
          canonicalCategory: String(d.canonical_category),
          bbox: {
            x: Number(d.bbox?.x ?? 0),
            y: Number(d.bbox?.y ?? 0),
            width: Number(d.bbox?.width ?? 0),
            height: Number(d.bbox?.height ?? 0),
            xMinPx: Number(d.bbox?.x_min_px ?? 0),
            yMinPx: Number(d.bbox?.y_min_px ?? 0),
            xMaxPx: Number(d.bbox?.x_max_px ?? 0),
            yMaxPx: Number(d.bbox?.y_max_px ?? 0),
          },
          score: Number(d.score ?? 0),
          modelName: String(d.model_name || 'SSDLite320-MobileNetV3-Large'),
          modelVersion: String(d.model_version || 'torchvision-COCO_V1'),
          isExactStreetlightClass: Boolean(d.is_exact_streetlight_class),
        }))
      : [];

    const qualityAssessment = mapQualityResponse(payload.quality_assessment);

    return {
      streetlightPresent:
        payload.streetlight_present === 'YES'
          ? StreetlightPresence.YES
          : payload.streetlight_present === 'NO'
          ? StreetlightPresence.NO
          : StreetlightPresence.UNCERTAIN,
      visibleCategories,
      observations: Array.isArray(payload.observations) ? payload.observations.map(String) : [],
      confidence: typeof payload.model_score === 'number' ? payload.model_score : null,
      visualSeverity:
        payload.visual_severity === 'HIGH'
          ? VisualSeverity.HIGH
          : payload.visual_severity === 'MEDIUM'
          ? VisualSeverity.MEDIUM
          : payload.visual_severity === 'LOW'
          ? VisualSeverity.LOW
          : VisualSeverity.UNKNOWN,
      suitableForAnalysis: Boolean(payload.suitable_for_analysis),
      limitations: Array.isArray(payload.limitations) ? payload.limitations.map(String) : [],
      provider: String(payload.provider_name || this.name),
      model: String(payload.model_name || config.visionModel),
      modelVersion: String(payload.model_version || 'v1.0-onnx-coco-imagenet-cv'),
      analyzedAt: String(payload.analyzed_at || analyzedAt),
      state: payload.suitable_for_analysis ? VisionAnalysisState.SUCCESS : VisionAnalysisState.NOT_SUITABLE,
      errorDetails: null,
      inferenceDurationMs: Number(payload.inference_duration_ms ?? 0),
      qualityAssessment,
      detectedObjects,
      unsupportedClasses: Array.isArray(payload.unsupported_classes) ? payload.unsupported_classes.map(String) : [],
      predictedOutcomeClass: String(payload.predicted_class || 'UNKNOWN'),
      assessmentOutcome: payload.assessment_outcome || AiAssessmentOutcome.NEEDS_MANUAL_REVIEW,
      uncertaintyReasons: Array.isArray(payload.uncertainty_reasons) ? payload.uncertainty_reasons.map(String) : [],
      recommendedAction: String(payload.recommended_action || 'MANUAL_VERIFICATION'),
    };
  }
}

export async function runLocalQualityCheck(
  imageBuffer: Buffer,
  mimeType: string,
  config: AiConfig
): Promise<ImageQualityAssessment | null> {
  if (config.providerMode !== 'REAL_LOCAL' || !config.aiServiceUrl) {
    return null;
  }
  try {
    const form = new FormData();
    const ext = mimeType.includes('jpeg') || mimeType.includes('jpg') ? 'jpg' : mimeType.includes('webp') ? 'webp' : 'png';
    form.append('image', new Blob([new Uint8Array(imageBuffer)], { type: mimeType || 'image/png' }), `upload.${ext}`);

    const headers: Record<string, string> = {};
    if (config.aiServiceToken) headers['X-AI-Service-Token'] = config.aiServiceToken;

    const res = await fetch(`${config.aiServiceUrl}/quality-check`, {
      method: 'POST',
      headers,
      body: form,
      signal: AbortSignal.timeout(Math.min(config.timeoutMs, 3500)),
    });
    if (!res.ok) return null;
    const data: any = await res.json();
    return mapQualityResponse(data.quality_assessment) || null;
  } catch {
    return null;
  }
}

export async function probeLocalAiServiceHealth(config: AiConfig): Promise<{
  reachable: boolean;
  status: string;
  modelsLoaded: boolean;
  memoryRssMb?: number;
}> {
  if (config.providerMode !== 'REAL_LOCAL') {
    return { reachable: false, status: config.providerMode, modelsLoaded: false };
  }
  try {
    const res = await fetch(`${config.aiServiceUrl}/health`, {
      signal: AbortSignal.timeout(1500),
    });
    if (!res.ok) return { reachable: false, status: `HTTP_${res.status}`, modelsLoaded: false };
    const data: any = await res.json();
    return {
      reachable: true,
      status: String(data.status || 'ok'),
      modelsLoaded: Boolean(data.models_loaded),
      memoryRssMb: typeof data.memory_rss_mb === 'number' ? data.memory_rss_mb : undefined,
    };
  } catch {
    return { reachable: false, status: 'OFFLINE', modelsLoaded: false };
  }
}
