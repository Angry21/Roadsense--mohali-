import { Router, Request, Response, NextFunction } from 'express';
import multer from 'multer';
import { getPersistenceService } from '../services/reportPersistence.js';
import { getResolutionService } from '../services/resolutionService.js';
import { createAppError } from '../middleware/errorHandler.js';
import { config } from '../config/index.js';
import type {
  ReportCreateRequest,
  ReportCreateResponse,
  ReportHistoryResponse,
  ReportDetailResponse,
  ReportPatchRequest,
  ReportPatchResponse,
  LocationEvidence,
} from '@roadsense/shared';

const router = Router();

const SUPPORTED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: config.maxImageBytes || 15 * 1024 * 1024,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    if (!SUPPORTED_MIME_TYPES.includes(file.mimetype)) {
      cb(createAppError('This image could not be read. Unsupported file format.', 400, 'IMG_UNSUPPORTED'));
      return;
    }
    cb(null, true);
  },
});

/**
 * /api/reports router
 *
 * Implements:
 * - POST /api/reports: Persist completed report draft with automated duplicate check
 * - GET  /api/reports: Retrieve local report history for current installation
 * - GET  /api/reports/:id: Retrieve single report details
 *
 * SECURITY & PRIVACY INVARIANTS:
 * - Local installation isolation via X-RoadSense-Installation-Id header.
 * - This installation identifier is an MVP convenience feature, NOT an authentication system.
 * - Client cannot override reportId, createdAt, updatedAt, duplicate status, or internal fields.
 * - Unrouted reports are valid and can be saved.
 */

// Helper to extract installation ID
function getInstallationId(req: Request): string {
  const header = req.headers['x-roadsense-installation-id'];
  if (typeof header === 'string' && header.trim().length > 0) {
    return header.trim();
  }
  return 'default-installation';
}

/**
 * POST /api/reports
 * Save completed report and execute duplicate detection.
 */
router.post('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const requestId =
      (res.locals['requestId'] as string) || req.headers['x-request-id']?.toString() || 'unknown';
    const installationId = getInstallationId(req);

    const body = req.body as Partial<ReportCreateRequest>;

    // 1. Payload validation
    if (!body || typeof body !== 'object') {
      return next(createAppError('Request body must be a valid JSON object.', 400, 'BAD_REQUEST'));
    }

    if (!body.image || !body.image.fileName || !body.image.mimeType) {
      return next(createAppError('Image evidence metadata is required.', 400, 'IMG_REQUIRED'));
    }

    if (!body.ai || !body.ai.analysis || !body.ai.meta) {
      return next(createAppError('AI analysis is required to persist a report.', 400, 'AI_REQUIRED'));
    }

    if (!body.routing || !body.routing.status) {
      return next(
        createAppError(
          'Routing evaluation result (routed or unrouted) is required.',
          400,
          'ROUTING_REQUIRED'
        )
      );
    }

    // Allowlisted payload construction - strictly discards any client-supplied reportId, duplicate, timestamps
    const payload: ReportCreateRequest = {
      image: {
        imageId: body.image.imageId ? String(body.image.imageId) : undefined,
        fileName: String(body.image.fileName),
        mimeType: body.image.mimeType,
        sizeBytes: Number(body.image.sizeBytes) || 1,
        width: Number(body.image.width) || 1,
        height: Number(body.image.height) || 1,
      },
      location: body.location
        ? {
            latitude: Number(body.location.latitude),
            longitude: Number(body.location.longitude),
            accuracyMeters: Number(body.location.accuracyMeters) || 0,
            capturedAt: body.location.capturedAt || new Date().toISOString(),
          }
        : null,
      ai: {
        analysis: body.ai.analysis,
        meta: body.ai.meta,
      },
      routing: body.routing,
    };

    const persistenceService = getPersistenceService();
    const result = await persistenceService.createReport(payload, installationId);

    const responseBody: ReportCreateResponse = {
      ok: true,
      reportId: result.reportId,
      status: result.status,
      duplicate: result.duplicate,
      requestId,
    };

    res.status(201).json(responseBody);
    return;
  } catch (err: unknown) {
    next(err);
    return;
  }
});

/**
 * GET /api/reports
 * Fetch report history scoped to current installation.
 */
router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const requestId =
      (res.locals['requestId'] as string) || req.headers['x-request-id']?.toString() || 'unknown';
    const installationId = getInstallationId(req);

    const persistenceService = getPersistenceService();
    const reports = await persistenceService.getHistory(installationId);

    const responseBody: ReportHistoryResponse = {
      ok: true,
      reports,
      requestId,
    };

    res.status(200).json(responseBody);
    return;
  } catch (err: unknown) {
    next(err);
    return;
  }
});

/**
 * GET /api/reports/:id
 * Retrieve details of a specific report.
 */
router.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const requestId =
      (res.locals['requestId'] as string) || req.headers['x-request-id']?.toString() || 'unknown';
    const reportId = req.params['id'];

    if (!reportId || !/^RS-MHL-[A-Za-z0-9-]+$/.test(reportId)) {
      return next(createAppError('Invalid report ID format.', 400, 'BAD_REQUEST'));
    }

    const persistenceService = getPersistenceService();
    const report = await persistenceService.getReportById(reportId);

    if (!report) {
      return next(createAppError('Report not found.', 404, 'REPORT_NOT_FOUND'));
    }

    const responseBody: ReportDetailResponse = {
      ok: true,
      report,
      requestId,
    };

    res.status(200).json(responseBody);
    return;
  } catch (err: unknown) {
    next(err);
    return;
  }
});

/**
 * PATCH /api/reports/:id
 * Update report complaint draft, lifecycle status, handoff metadata, or reference ID.
 */
router.patch('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const requestId =
      (res.locals['requestId'] as string) || req.headers['x-request-id']?.toString() || 'unknown';
    const reportId = req.params['id'];
    const installationId = getInstallationId(req);

    if (!reportId || !/^RS-MHL-[A-Za-z0-9-]+$/.test(reportId)) {
      return next(createAppError('Invalid report ID format.', 400, 'BAD_REQUEST'));
    }

    const body = req.body as Partial<ReportPatchRequest>;
    if (!body || typeof body !== 'object') {
      return next(createAppError('Request body must be a valid JSON object.', 400, 'BAD_REQUEST'));
    }

    const persistenceService = getPersistenceService();
    const updatedReport = await persistenceService.patchReport(reportId, body, installationId);

    const responseBody: ReportPatchResponse = {
      ok: true,
      reportId: updatedReport.reportId,
      status: updatedReport.status,
      complaint: updatedReport.complaint,
      submission: updatedReport.submission,
      civicIntelligence: updatedReport.civicIntelligence,
      citizenObservations: updatedReport.citizenObservations,
      approvedComplaint: updatedReport.approvedComplaint,
      requestId,
    };

    res.status(200).json(responseBody);
    return;
  } catch (err: unknown) {
    next(err);
    return;
  }
});

/**
 * POST /api/reports/:id/intelligence
 * Re-evaluate civic intelligence with citizen observations and update complaint draft.
 */
router.post('/:id/intelligence', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const requestId =
      (res.locals['requestId'] as string) || req.headers['x-request-id']?.toString() || 'unknown';
    const reportId = req.params['id'];
    const installationId = getInstallationId(req);

    if (!reportId || !/^RS-MHL-[A-Za-z0-9-]+$/.test(reportId)) {
      return next(createAppError('Invalid report ID format.', 400, 'BAD_REQUEST'));
    }

    const persistenceService = getPersistenceService();
    const existing = await persistenceService.getReportById(reportId, installationId);
    if (!existing) {
      return next(createAppError('Report not found.', 404, 'REPORT_NOT_FOUND'));
    }

    const { citizenObservations, style, locationNote } = req.body || {};

    const intelService = (await import('../services/civicIntelligence/index.js')).getCivicIntelligenceService();
    const intelResult = await intelService.processReportIntelligence({
      reportId,
      analysisId: existing.analysisId,
      locationId: existing.locationId,
      analysis: existing.ai.analysis,
      location: existing.location,
      locationNote: locationNote || existing.complaint?.locationNote,
      routing: existing.routing,
      imageDimensions: {
        width: existing.image.width,
        height: existing.image.height,
      },
      citizenObservations,
      style,
    });

    // Protect historical sent complaint from being overwritten by re-analysis
    const wasAlreadySubmitted =
      existing.status === 'submitted_by_user' ||
      existing.status === 'reference_recorded' ||
      existing.emailTrace?.status === 'EMAIL_SENT' ||
      Boolean(existing.approvedComplaint);

    const patchPayload: Partial<ReportPatchRequest> = {
      civicIntelligence: intelResult.intelligence,
      citizenObservations,
    };

    if (!wasAlreadySubmitted) {
      patchPayload.complaint = {
        subject: intelResult.draft.subject,
        body: intelResult.draft.body,
        locationNote: locationNote || existing.complaint?.locationNote,
        templateVersion: intelResult.draft.templateVersion,
        generatedByAI: true,
        isEdited: false,
      };
    }

    const updated = await persistenceService.patchReport(
      reportId,
      patchPayload,
      installationId
    );

    res.status(200).json({
      ok: true,
      reportId: updated.reportId,
      intelligence: intelResult.intelligence,
      draft: intelResult.draft,
      requestId,
    });
    return;
  } catch (err: unknown) {
    next(err);
    return;
  }
});

/**
 * POST /api/reports/:id/resolution
 * Submit mandatory after-repair photographic evidence to close or request verification.
 */
router.post(
  '/:id/resolution',
  upload.single('image'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const requestId =
        (res.locals['requestId'] as string) || req.headers['x-request-id']?.toString() || 'unknown';
      const reportId = req.params['id'];
      const installationId = getInstallationId(req);

      if (!reportId || !/^RS-MHL-[A-Za-z0-9-]+$/.test(reportId)) {
        return next(createAppError('Invalid report ID format.', 400, 'BAD_REQUEST'));
      }

      let imageBuffer: Buffer | undefined = req.file?.buffer;
      let fileName = req.file?.originalname || 'after_repair.jpg';
      let mimeType = req.file?.mimetype || 'image/jpeg';

      // Support JSON base64 if not sent as multipart
      if (!imageBuffer && req.body?.imageBase64) {
        try {
          const rawBase64 = req.body.imageBase64.replace(/^data:image\/\w+;base64,/, '');
          imageBuffer = Buffer.from(rawBase64, 'base64');
          fileName = req.body.fileName || 'after_repair.jpg';
          mimeType = req.body.mimeType || 'image/jpeg';
        } catch {
          return next(createAppError('Invalid base64 image data.', 400, 'IMG_INVALID'));
        }
      }

      if (!imageBuffer || imageBuffer.length === 0) {
        return next(
          createAppError(
            'Mandatory after-repair photograph is required to submit resolution.',
            400,
            'IMG_REQUIRED'
          )
        );
      }

      let location: LocationEvidence | null = null;
      if (req.body?.latitude && req.body?.longitude) {
        location = {
          latitude: Number(req.body.latitude),
          longitude: Number(req.body.longitude),
          accuracyMeters: Number(req.body.accuracyMeters) || 0,
          capturedAt: req.body.capturedAt || new Date().toISOString(),
          source: req.body.source || 'manual',
        };
      } else if (req.body?.location) {
        try {
          const parsedLoc = typeof req.body.location === 'string' ? JSON.parse(req.body.location) : req.body.location;
          if (parsedLoc?.latitude && parsedLoc?.longitude) {
            location = {
              latitude: Number(parsedLoc.latitude),
              longitude: Number(parsedLoc.longitude),
              accuracyMeters: Number(parsedLoc.accuracyMeters) || 0,
              capturedAt: parsedLoc.capturedAt || new Date().toISOString(),
              source: parsedLoc.source || 'manual',
            };
          }
        } catch {
          // ignore location parse error
        }
      }

      const resolutionService = getResolutionService();
      const updatedDoc = await resolutionService.submitResolutionEvidence({
        reportId,
        installationId,
        imageBuffer,
        fileName,
        mimeType,
        location,
        submittedByRole: req.body?.submittedByRole || 'citizen',
        submittedByEmail: req.body?.submittedByEmail,
        notes: req.body?.notes || '',
      });

      res.status(200).json({
        ok: true,
        reportId: updatedDoc.reportId,
        status: updatedDoc.status,
        resolution: updatedDoc.resolution,
        resolutionAuditTrail: updatedDoc.resolutionAuditTrail,
        requestId,
      });
      return;
    } catch (err: unknown) {
      next(err);
      return;
    }
  }
);

/**
 * POST /api/reports/:id/verify-resolution
 * Human verification step to approve or reject after-repair closure.
 */
router.post('/:id/verify-resolution', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const requestId =
      (res.locals['requestId'] as string) || req.headers['x-request-id']?.toString() || 'unknown';
    const reportId = req.params['id'];
    const installationId = getInstallationId(req);

    if (!reportId || !/^RS-MHL-[A-Za-z0-9-]+$/.test(reportId)) {
      return next(createAppError('Invalid report ID format.', 400, 'BAD_REQUEST'));
    }

    const { action, verifiedBy, performedByRole = 'official', verificationNotes, rejectionReason } = req.body || {};

    if (!action || (action !== 'verify' && action !== 'reject')) {
      return next(createAppError("Action must be either 'verify' or 'reject'.", 400, 'BAD_REQUEST'));
    }

    const resolutionService = getResolutionService();
    const updatedDoc = await resolutionService.verifyResolution({
      reportId,
      installationId,
      action,
      verifiedBy: verifiedBy || 'Civic Reviewer',
      performedByRole,
      verificationNotes,
      rejectionReason,
    });

    res.status(200).json({
      ok: true,
      reportId: updatedDoc.reportId,
      status: updatedDoc.status,
      resolution: updatedDoc.resolution,
      resolutionAuditTrail: updatedDoc.resolutionAuditTrail,
      requestId,
    });
    return;
  } catch (err: unknown) {
    next(err);
    return;
  }
});

export { router as reportsRouter };
