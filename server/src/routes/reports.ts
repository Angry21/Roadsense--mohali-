import { Router, Request, Response, NextFunction } from 'express';
import { getPersistenceService } from '../services/reportPersistence.js';
import { createAppError } from '../middleware/errorHandler.js';
import type {
  ReportCreateRequest,
  ReportCreateResponse,
  ReportHistoryResponse,
  ReportDetailResponse,
  ReportPatchRequest,
  ReportPatchResponse,
} from '@roadsense/shared';

const router = Router();

/**
 * /api/reports router
 *
 * Implements:
 * - POST /api/reports: Persist completed report draft with automated duplicate check
 * - GET  /api/reports: Public Pothole Library (anonymized across all installations, filterable by area/status)
 * - GET  /api/reports/:id: Retrieve anonymized report details
 *
 * SECURITY & PRIVACY INVARIANTS:
 * - Zero citizen email PII exposed in public library/detail responses.
 * - Citizen/public closure attempts are blocked with 403 AUTHORITY_ONLY_CLOSURE.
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
 * Fetch anonymized Public Pothole Library reports across all areas/devices.
 * Supports ?area=<search>&status=<open|resolved|all|...>
 */
router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const requestId =
      (res.locals['requestId'] as string) || req.headers['x-request-id']?.toString() || 'unknown';
    const area = typeof req.query['area'] === 'string' ? req.query['area'].trim() : undefined;
    const status = typeof req.query['status'] === 'string' ? req.query['status'].trim() : undefined;

    const persistenceService = getPersistenceService();
    const reports = await persistenceService.getHistory({ area, status });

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

    if (
      body.status === 'resolved' ||
      body.status === 'resolution_submitted' ||
      (body as { resolution?: unknown }).resolution !== undefined
    ) {
      return next(
        createAppError(
          'Only verified municipal authority email channels can close or resolve reports.',
          403,
          'AUTHORITY_ONLY_CLOSURE'
        )
      );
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
 * Blocked for public/citizen callers: only verified municipal authority email replies may resolve reports.
 */
router.post('/:id/resolution', (_req: Request, _res: Response, next: NextFunction) => {
  next(
    createAppError(
      'Only verified municipal authority email channels can submit repair closure evidence.',
      403,
      'AUTHORITY_ONLY_CLOSURE'
    )
  );
});

/**
 * POST /api/reports/:id/verify-resolution
 * Blocked for public/citizen callers: only verified municipal authority email replies may verify or close repairs.
 */
router.post('/:id/verify-resolution', (_req: Request, _res: Response, next: NextFunction) => {
  next(
    createAppError(
      'Only verified municipal authority email channels can verify or close repairs.',
      403,
      'AUTHORITY_ONLY_CLOSURE'
    )
  );
});

export { router as reportsRouter };
