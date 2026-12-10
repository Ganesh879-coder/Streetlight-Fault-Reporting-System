import { Request, Response, NextFunction } from 'express';
import { CreateEvidenceSchema } from '@streetlight-care/shared';
import {
  createEvidence,
  getEvidenceById,
  getEvidenceImageFile,
  EvidenceError,
} from '../services/evidenceService.js';
import { getAiConfig } from '../services/ai/aiConfig.js';
import { runLocalQualityCheck } from '../services/ai/providers/localPythonVisionProvider.js';

export async function uploadEvidence(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'MISSING_FILE',
          message: 'An image file is required. Please capture or select a photo.',
        },
      });
    }

    if (!req.user) {
      return res.status(401).json({
        success: false,
        error: {
          code: 'UNAUTHENTICATED',
          message: 'Authentication required to upload evidence.',
        },
      });
    }

    // Validate geolocation and client metadata
    const parsedGeo = CreateEvidenceSchema.parse(req.body);

    // Security invariant: strictly bind evidence to authenticated user's ID
    const evidence = await createEvidence(req.user.id, req.file.buffer, parsedGeo);

    // Best-effort non-blocking photographic quality guidance for residents (never blocks urgent hazard submissions)
    const aiCfg = getAiConfig();
    const qualityGuidance = await runLocalQualityCheck(req.file.buffer, evidence.mimeType, aiCfg);

    return res.status(201).json({
      success: true,
      data: {
        evidence,
        qualityGuidance,
      },
      message: 'Streetlight evidence successfully staged for reporting.',
    });
  } catch (error) {
    if (error instanceof EvidenceError) {
      return res.status(error.statusCode).json({
        success: false,
        error: {
          code: error.code,
          message: error.message,
        },
      });
    }
    next(error);
  }
}

export async function getEvidence(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        error: { code: 'UNAUTHENTICATED', message: 'Authentication required.' },
      });
    }

    const evidence = await getEvidenceById(req.params.id, req.user);

    return res.status(200).json({
      success: true,
      data: {
        evidence,
      },
    });
  } catch (error) {
    if (error instanceof EvidenceError) {
      return res.status(error.statusCode).json({
        success: false,
        error: {
          code: error.code,
          message: error.message,
        },
      });
    }
    next(error);
  }
}

export async function streamEvidenceImage(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        error: { code: 'UNAUTHENTICATED', message: 'Authentication required.' },
      });
    }

    const { readResult, mimeType, fileSizeBytes } = await getEvidenceImageFile(
      req.params.id,
      req.user
    );

    res.setHeader('Content-Type', mimeType);
    res.setHeader('Content-Length', fileSizeBytes);
    res.setHeader('Cache-Control', 'private, max-age=3600, no-transform');
    res.setHeader('X-Content-Type-Options', 'nosniff');

    if (readResult.buffer) {
      return res.send(readResult.buffer);
    }
    if (readResult.stream) {
      readResult.stream.pipe(res);
      return;
    }
    throw new EvidenceError('Evidence stream unavailable', 500, 'STORAGE_READ_ERROR');
  } catch (error) {
    if (error instanceof EvidenceError) {
      return res.status(error.statusCode).json({
        success: false,
        error: {
          code: error.code,
          message: error.message,
        },
      });
    }
    next(error);
  }
}
