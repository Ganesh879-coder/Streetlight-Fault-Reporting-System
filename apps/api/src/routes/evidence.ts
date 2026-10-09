import { Router, Request, Response, NextFunction } from 'express';
import multer from 'multer';
import {
  uploadEvidence,
  getEvidence,
  streamEvidenceImage,
} from '../controllers/evidenceController.js';
import { requireAuth, validateOriginCsrf } from '../middleware/authMiddleware.js';
import { MAX_IMAGE_FILE_SIZE_BYTES } from '@streetlight-care/shared';

const router = Router();

// Configure Multer for memory buffer inspection
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_IMAGE_FILE_SIZE_BYTES,
    files: 1,
  },
});

// Middleware to handle Multer upload errors gracefully
function handleUpload(req: Request, res: Response, next: NextFunction) {
  upload.single('image')(req, res, (err: any) => {
    if (err) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({
          success: false,
          error: {
            code: 'FILE_TOO_LARGE',
            message: 'Image size exceeds the 10 MB limit.',
          },
        });
      }
      return res.status(400).json({
        success: false,
        error: {
          code: 'UPLOAD_ERROR',
          message: err.message || 'File upload error',
        },
      });
    }
    next();
  });
}

// Routes
router.post('/', requireAuth, validateOriginCsrf, handleUpload, uploadEvidence);
router.get('/:id', requireAuth, getEvidence);
router.get('/:id/image', requireAuth, streamEvidenceImage);

export default router;
