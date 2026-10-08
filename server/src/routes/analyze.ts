import crypto from 'crypto';
import { Router, Request, Response, NextFunction } from 'express';
import multer from 'multer';
import { config } from '../config/index.js';
import { createAppError } from '../middleware/errorHandler.js';
import { getAIProvider, AIProviderError } from '../services/AIProvider.js';
import { saveOriginalImage, getImageById, getImageBuffer } from '../services/imageStorage.js';
import type { AnalyzeResponse } from '@roadsense/shared';

const router = Router();

const SUPPORTED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

// Configure in-memory upload storage
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: config.maxImageBytes,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    if (!SUPPORTED_MIME_TYPES.includes(file.mimetype)) {
      cb(new MulterMimeError('This image could not be read. Unsupported file format.'));
      return;
    }
    cb(null, true);
  },
});

class MulterMimeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MulterMimeError';
  }
}

/**
 * POST /api/analyze
 *
 * Receives multipart/form-data containing:
 * - image (binary file: JPEG, PNG, or WebP)
 * - requestId (optional form field; falls back to X-Request-ID header)
 *
 * CRITICAL FULL-FRAME INVARIANT:
 * The complete image buffer received from the client is forwarded directly
 * to the AI vision adapter. Under NO circumstances is the image cropped,
 * masked, or altered before vision analysis.
 */
router.post(
  '/',
  (req: Request, res: Response, next: NextFunction) => {
    upload.single('image')(req, res, (err: unknown) => {
      if (err) {
        if (err instanceof multer.MulterError) {
          if (err.code === 'LIMIT_FILE_SIZE') {
            return next(
              createAppError(
                'Image is too large. Maximum supported size is 10 MB.',
                413,
                'IMG_TOO_LARGE'
              )
            );
          }
          return next(createAppError(err.message, 400, 'IMG_INVALID'));
        }
        if (err instanceof MulterMimeError) {
          return next(createAppError(err.message, 400, 'IMG_INVALID'));
        }
        return next(createAppError('Image upload failed.', 400, 'IMG_INVALID'));
      }
      next();
    });
  },
  async (req: Request, res: Response, next: NextFunction) => {
    const requestId = (res.locals['requestId'] as string) || req.body?.requestId || 'unknown';

    // 1. Verify file exists
    if (!req.file) {
      return next(createAppError('Please add a road photo.', 400, 'IMG_REQUIRED'));
    }

    // 2. Verify MIME type
    if (!SUPPORTED_MIME_TYPES.includes(req.file.mimetype)) {
      return next(
        createAppError(
          'This image could not be read. Only JPEG, PNG, and WebP are supported.',
          400,
          'IMG_INVALID'
        )
      );
    }

    // 3. Verify buffer length
    if (req.file.buffer.length === 0) {
      return next(createAppError('This image could not be read. File is empty.', 400, 'IMG_INVALID'));
    }

    // 4. Send the COMPLETE, uncropped frame to the configured AI provider
    try {
      const provider = getAIProvider();
      let mockScenario =
        (req.headers['x-mock-scenario'] as string) || (req.body?.mockScenario as string);

      // In mock mode only, allow filename keywords to deterministically drive demo scenarios
      if (provider.name === 'mock-ai-provider' && !mockScenario && req.file.originalname) {
        const lowerName = req.file.originalname.toLowerCase();
        if (lowerName.includes('clean')) {
          mockScenario = 'valid_clean_road';
        } else if (lowerName.includes('poor') || lowerName.includes('reject') || lowerName.includes('blur')) {
          mockScenario = 'rejected';
        } else if (lowerName.includes('ambiguous') || lowerName.includes('shadow')) {
          mockScenario = 'ambiguous';
        } else if (lowerName.includes('pothole') || lowerName.includes('damage')) {
          mockScenario = 'valid_pothole';
        }
      }

      console.log(
        `[RoadSense AI] [${requestId}] Analyzing image (${req.file.mimetype}, ${req.file.size} bytes) via ${provider.name} (${provider.model})`
      );

      // Persist unmodified evidence binary with cryptographic SHA-256 (Phase 5)
      const storedImage = saveOriginalImage(
        req.file.buffer,
        req.file.originalname,
        req.file.mimetype
      );

      const analysisId = `ANL-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;

      const result = await provider.analyzeRoadImage({
        imageBuffer: req.file.buffer,
        mimeType: req.file.mimetype,
        requestId,
        mockScenario,
      });

      const responseBody: AnalyzeResponse = {
        ok: true,
        analysis: result.analysis,
        meta: result.meta,
        requestId,
        imageId: storedImage.imageId,
        analysisId,
        sha256: storedImage.sha256,
      };

      res.status(200).json(responseBody);
    } catch (err: unknown) {
      if (err instanceof AIProviderError) {
        return next(createAppError(err.message, err.statusCode, err.code));
      }
      return next(
        createAppError(
          (err as Error)?.message || 'AI vision provider encountered an unhandled error.',
          503,
          'AI_UNAVAILABLE'
        )
      );
    }
  }
);

/**
 * GET /api/analyze/images/:id
 * Retrieve original evidence image binary for audit and inspection.
 */
router.get('/images/:id', (req: Request, res: Response, next: NextFunction) => {
  const imageId = req.params['id'];
  if (!imageId) {
    return next(createAppError('Image identifier is required.', 400, 'IMG_REQUIRED'));
  }
  const info = getImageById(imageId);
  const buffer = getImageBuffer(imageId);
  if (!info || !buffer) {
    return next(createAppError('Image evidence not found.', 404, 'NOT_FOUND'));
  }
  res.setHeader('Content-Type', info.mimeType);
  res.setHeader('Content-Length', buffer.length.toString());
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.send(buffer);
});

export { router as analyzeRouter };
