import { Router, Request, Response } from 'express';
import {
  getStreetlightsWithStats,
  getStreetlightById,
  updateStreetlightStatus,
  createStreetlightAsset,
  updateStreetlightAsset,
  bulkImportStreetlights,
  StreetlightError,
} from '../services/streetlightService.js';
import { requireAuth, requireRole, validateOriginCsrf } from '../middleware/authMiddleware.js';
import {
  StreetlightFilter,
  UpdateStreetlightStatusSchema,
  CreateStreetlightSchema,
  UpdateStreetlightSchema,
  BulkImportStreetlightsSchema,
  UserRole,
} from '@streetlight-care/shared';

const router = Router();

/**
 * GET /api/v1/streetlights
 * Public access: Residents and administrators can view registered streetlights,
 * color-coded statuses, and citywide dashboard counters.
 */
router.get('/', async (req: Request, res: Response) => {
  try {
    const filter: StreetlightFilter = {
      status: req.query.status as string | undefined,
      locality: req.query.locality as string | undefined,
      wardNumber: req.query.wardNumber ? parseInt(req.query.wardNumber as string, 10) : undefined,
      search: req.query.search as string | undefined,
    };

    const result = await getStreetlightsWithStats({
      ...filter,
      includeArchived: req.query.includeArchived === 'true' && req.user?.role === UserRole.ADMIN,
    });
    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error: any) {
    console.error('Error fetching streetlights:', error);
    return res.status(500).json({
      success: false,
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Failed to retrieve streetlights.',
      },
    });
  }
});

/**
 * GET /api/v1/streetlights/stats
 * Public access: Returns citywide streetlight counts by status.
 */
router.get('/stats', async (_req: Request, res: Response) => {
  try {
    const { stats } = await getStreetlightsWithStats();
    return res.status(200).json({
      success: true,
      data: { stats },
    });
  } catch (error: any) {
    console.error('Error fetching streetlight stats:', error);
    return res.status(500).json({
      success: false,
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Failed to retrieve streetlight statistics.',
      },
    });
  }
});

/**
 * GET /api/v1/streetlights/admin/all
 * Admin only: Returns all streetlights including archived poles with optional filters.
 */
router.get('/admin/all', requireAuth, requireRole([UserRole.ADMIN]), async (req: Request, res: Response) => {
  try {
    const filter: StreetlightFilter = {
      status: req.query.status as string | undefined,
      locality: req.query.locality as string | undefined,
      search: req.query.search as string | undefined,
    };
    const result = await getStreetlightsWithStats({
      ...filter,
      includeArchived: req.query.includeArchived === 'true',
    });
    return res.status(200).json({ success: true, data: result });
  } catch (error: any) {
    return res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Failed to retrieve admin streetlight inventory.' },
    });
  }
});

/**
 * GET /api/v1/streetlights/:id
 * Public access: View specific streetlight details and complaint history.
 */
router.get('/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const streetlight = await getStreetlightById(id);
    return res.status(200).json({
      success: true,
      data: { streetlight },
    });
  } catch (error: any) {
    if (error instanceof StreetlightError) {
      return res.status(error.statusCode).json({
        success: false,
        error: {
          code: error.code,
          message: error.message,
        },
      });
    }
    return res.status(500).json({
      success: false,
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Failed to retrieve streetlight details.',
      },
    });
  }
});

/**
 * PATCH /api/v1/streetlights/:id/status
 * Administrative / Maintenance access: Update verified status of a streetlight.
 * Residents are strictly forbidden (403 Forbidden).
 */
router.patch('/:id/status', requireAuth, requireRole([UserRole.ADMIN]), async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const parsed = UpdateStreetlightStatusSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid status update parameters.',
          details: parsed.error.issues,
        },
      });
    }

    const updated = await updateStreetlightStatus(
      id,
      parsed.data.status,
      parsed.data.remarks,
      req.user!
    );

    return res.status(200).json({
      success: true,
      data: { streetlight: updated },
    });
  } catch (error: any) {
    if (error instanceof StreetlightError) {
      return res.status(error.statusCode).json({
        success: false,
        error: {
          code: error.code,
          message: error.message,
        },
      });
    }
    console.error('Error updating streetlight status:', error);
    return res.status(500).json({
      success: false,
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Failed to update streetlight status.',
      },
    });
  }
});

/**
 * POST /api/v1/streetlights
 * Admin only: Create a new streetlight physical inventory asset
 */
router.post('/', requireAuth, requireRole([UserRole.ADMIN]), validateOriginCsrf, async (req: Request, res: Response) => {
  try {
    const parsed = CreateStreetlightSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid streetlight parameters.',
          details: parsed.error.issues,
        },
      });
    }

    const streetlight = await createStreetlightAsset(parsed.data, req.user!);
    return res.status(201).json({ success: true, data: { streetlight } });
  } catch (error: any) {
    if (error instanceof StreetlightError) {
      return res.status(error.statusCode).json({
        success: false,
        error: { code: error.code, message: error.message },
      });
    }
    return res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Failed to create streetlight asset.' },
    });
  }
});

/**
 * PATCH /api/v1/streetlights/:id
 * Admin only: Edit streetlight inventory attributes, verify, or archive asset
 */
router.patch('/:id', requireAuth, requireRole([UserRole.ADMIN]), validateOriginCsrf, async (req: Request, res: Response) => {
  try {
    const parsed = UpdateStreetlightSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid streetlight update fields.',
          details: parsed.error.issues,
        },
      });
    }

    const streetlight = await updateStreetlightAsset(req.params.id, parsed.data, req.user!);
    return res.status(200).json({ success: true, data: { streetlight } });
  } catch (error: any) {
    if (error instanceof StreetlightError) {
      return res.status(error.statusCode).json({
        success: false,
        error: { code: error.code, message: error.message },
      });
    }
    return res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Failed to update streetlight asset.' },
    });
  }
});

/**
 * POST /api/v1/streetlights/bulk-import
 * Admin only: Validated bulk CSV import for streetlight assets
 */
router.post('/bulk-import', requireAuth, requireRole([UserRole.ADMIN]), validateOriginCsrf, async (req: Request, res: Response) => {
  try {
    const parsed = BulkImportStreetlightsSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid CSV import payload.',
          details: parsed.error.issues,
        },
      });
    }

    const result = await bulkImportStreetlights(parsed.data, req.user!);
    return res.status(201).json({ success: true, data: result });
  } catch (error: any) {
    if (error instanceof StreetlightError) {
      return res.status(error.statusCode).json({
        success: false,
        error: { code: error.code, message: error.message },
      });
    }
    return res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Failed to bulk import streetlight assets.' },
    });
  }
});

export default router;
