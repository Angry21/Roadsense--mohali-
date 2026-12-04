import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import { app } from '../src/index.js';
import {
  setPersistenceService,
  PersistenceService,
  MongoPersistenceService,
  generateReportId,
} from '../src/services/reportPersistence.js';
import { DatabaseError } from '../src/db/connection.js';
import { createAppError } from '../src/middleware/errorHandler.js';
import type {
  ReportCreateRequest,
  ReportHistoryItem,
  ReportDetailResponse,
  ReportStatus,
  ReportPatchRequest,
  ComplaintDraft,
  SubmissionData,
} from '@roadsense/shared';
import { generateComplaintDraft, canTransition } from '@roadsense/shared';

// In-Memory test double implementing PersistenceService for isolated API tests
class InMemoryPersistenceService implements PersistenceService {
  private reports: Array<{
    reportId: string;
    installationId: string;
    payload: ReportCreateRequest;
    status: ReportStatus;
    duplicate: {
      isPossibleDuplicate: boolean;
      matchedReportId: string | null;
      distanceMeters: number | null;
      reason: string;
    };
    complaint: ComplaintDraft;
    submission: SubmissionData;
    createdAt: Date;
  }> = [];

  public shouldFailWithDbError = false;

  async createReport(payload: ReportCreateRequest, installationId: string) {
    if (this.shouldFailWithDbError) {
      throw new DatabaseError(
        'DB_UNAVAILABLE',
        'Your report could not be saved. Database is temporarily unavailable.'
      );
    }

    const reportId = generateReportId();
    // Simulate duplicate check: if another report exists with same damageType, flag it
    const existing = this.reports.find(
      (r) => r.payload.ai.analysis.damage_type === payload.ai.analysis.damage_type
    );

    const duplicate = existing
      ? {
          isPossibleDuplicate: true,
          matchedReportId: existing.reportId,
          distanceMeters: 14.5,
          reason: 'A recent report with the same damage type exists within 30 metres.',
        }
      : {
          isPossibleDuplicate: false,
          matchedReportId: null,
          distanceMeters: null,
          reason: 'No recent nearby report with the same damage type was found.',
        };

    const status: ReportStatus = duplicate.isPossibleDuplicate
      ? 'duplicate'
      : 'complaint_ready';

    const complaint =
      payload.complaint ||
      generateComplaintDraft({
        reportId,
        damageType: payload.ai.analysis.damage_type,
        severity: payload.ai.analysis.severity,
        description: payload.ai.analysis.description,
        location: payload.location,
        routing: payload.routing,
        capturedAt: payload.location?.capturedAt,
      });

    const submission: SubmissionData = {
      submissionConfirmedByUser: false,
    };

    this.reports.push({
      reportId,
      installationId,
      payload,
      status,
      duplicate,
      complaint,
      submission,
      createdAt: new Date(),
    });

    return {
      reportId,
      status,
      duplicate,
      complaint,
    };
  }

  async getHistory(
    filtersOrInstallationId?: { area?: string; status?: string } | string
  ): Promise<ReportHistoryItem[]> {
    if (this.shouldFailWithDbError) {
      throw new DatabaseError(
        'DB_UNAVAILABLE',
        'Report history could not be retrieved. Database is temporarily unavailable.'
      );
    }

    const filters =
      typeof filtersOrInstallationId === 'object' && filtersOrInstallationId !== null
        ? filtersOrInstallationId
        : {};

    return this.reports
      .filter((r) => {
        if (filters.status && filters.status !== 'all') {
          if (filters.status === 'open' && ['resolved', 'cancelled', 'failed'].includes(r.status)) {
            return false;
          }
          if (filters.status === 'resolved' && r.status !== 'resolved') {
            return false;
          }
        }
        if (filters.area && filters.area.trim().length > 0) {
          const needle = filters.area.trim().toLowerCase();
          const haystack = [
            r.reportId,
            r.complaint?.locationNote,
            r.complaint?.subject,
            r.complaint?.body,
            r.payload.routing.route?.authorityName,
          ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
          if (!haystack.includes(needle)) {
            return false;
          }
        }
        return true;
      })
      .map((r) => ({
        reportId: r.reportId,
        imageId: r.payload.image.imageId,
        createdAt: r.createdAt.toISOString(),
        location: r.payload.location
          ? {
              latitude: r.payload.location.latitude,
              longitude: r.payload.location.longitude,
              accuracyMeters: r.payload.location.accuracyMeters,
            }
          : null,
        ai: {
          assessment: r.payload.ai.analysis.assessment,
          damageType: r.payload.ai.analysis.damage_type,
          severity: r.payload.ai.analysis.severity,
          description: r.payload.ai.analysis.description,
        },
        routingStatus: r.payload.routing.status,
        suggestedAuthorityName: r.payload.routing.route?.authorityName,
        areaLabel: r.complaint?.locationNote,
        duplicate: r.duplicate,
        status: r.status,
        complaint: r.complaint,
        submission: r.submission,
      }));
  }

  async getReportById(
    reportId: string,
    installationId?: string
  ): Promise<ReportDetailResponse['report'] | null> {
    if (this.shouldFailWithDbError) {
      throw new DatabaseError(
        'DB_UNAVAILABLE',
        'Report details could not be retrieved. Database is temporarily unavailable.'
      );
    }

    const found = this.reports.find(
      (r) => r.reportId === reportId && (!installationId || r.installationId === installationId)
    );
    if (!found) return null;

    return {
      reportId: found.reportId,
      createdAt: found.createdAt.toISOString(),
      updatedAt: found.createdAt.toISOString(),
      image: found.payload.image,
      location: found.payload.location,
      ai: found.payload.ai,
      routing: found.payload.routing,
      duplicate: found.duplicate,
      status: found.status,
      complaint: found.complaint,
      submission: found.submission,
    };
  }

  async patchReport(
    reportId: string,
    patch: ReportPatchRequest,
    installationId: string
  ): Promise<ReportDetailResponse['report']> {
    if (this.shouldFailWithDbError) {
      throw new DatabaseError(
        'DB_UNAVAILABLE',
        'Report could not be updated. Database is temporarily unavailable.'
      );
    }

    const found = this.reports.find((r) => r.reportId === reportId);
    if (!found) {
      throw createAppError('Report not found.', 404, 'REPORT_NOT_FOUND');
    }

    if (found.installationId !== installationId) {
      throw createAppError('Report not found or not accessible.', 404, 'REPORT_NOT_FOUND');
    }

    if (patch.status && patch.status !== found.status) {
      if (!canTransition(found.status, patch.status)) {
        throw createAppError(
          `Illegal report state transition: cannot transition from '${found.status}' to '${patch.status}'.`,
          400,
          'BAD_REQUEST'
        );
      }
      found.status = patch.status;
    }

    if (patch.complaint) {
      if (patch.complaint.subject !== undefined) {
        if (typeof patch.complaint.subject !== 'string' || patch.complaint.subject.trim().length === 0) {
          throw createAppError('Complaint subject cannot be empty.', 400, 'BAD_REQUEST');
        }
        found.complaint.subject = patch.complaint.subject.trim();
      }
      if (patch.complaint.body !== undefined) {
        if (typeof patch.complaint.body !== 'string' || patch.complaint.body.trim().length === 0) {
          throw createAppError('Complaint body cannot be empty.', 400, 'BAD_REQUEST');
        }
        found.complaint.body = patch.complaint.body.trim();
      }
      if (patch.complaint.locationNote !== undefined) {
        found.complaint.locationNote = String(patch.complaint.locationNote).trim();
      }
      found.complaint.isEdited = true;
      found.complaint.editedAt = new Date().toISOString();
    }

    if (patch.submission) {
      found.submission = {
        ...found.submission,
        ...patch.submission,
      };
      if (patch.submission.referenceId) {
        found.submission.referenceId = String(patch.submission.referenceId).trim();
        found.submission.referenceRecordedAt = new Date().toISOString();
      }
    }

    return (await this.getReportById(reportId, installationId))!;
  }

  clear() {
    this.reports = [];
    this.shouldFailWithDbError = false;
  }
}

describe('POST /api/reports & GET /api/reports API Endpoint Tests', () => {
  let memoryService: InMemoryPersistenceService;

  const validPayload: ReportCreateRequest = {
    image: {
      fileName: 'road_photo.jpg',
      mimeType: 'image/jpeg',
      sizeBytes: 2048,
      width: 1920,
      height: 1080,
    },
    location: {
      latitude: 30.7046,
      longitude: 76.7179,
      accuracyMeters: 10,
      capturedAt: new Date().toISOString(),
    },
    ai: {
      analysis: {
        image_quality: 'acceptable',
        assessment: 'damaged',
        damage_type: 'pothole',
        severity: 'high',
        description: 'Cavity on road.',
        reason: 'Broken asphalt.',
      },
      meta: {
        provider: 'mock-ai-provider',
        model: 'mock-vision-v1',
        schemaVersion: '1.0',
        promptVersion: '1.0',
      },
    },
    routing: {
      status: 'routed',
      route: {
        authorityId: 'mc-mohali-general',
        authorityName: 'Municipal Corporation SAS Nagar (Mohali)',
        channel: {
          type: 'portal',
          label: 'Official MC portal',
          url: 'https://e-nigam.punjab.gov.in',
        },
      },
      reason: 'Supported area.',
      limitations: ['This route does not prove exact road ownership.'],
    },
  };

  beforeEach(() => {
    memoryService = new InMemoryPersistenceService();
    setPersistenceService(memoryService);
  });

  afterEach(() => {
    memoryService.clear();
    setPersistenceService(new MongoPersistenceService());
  });

  describe('POST /api/reports', () => {
    it('creates a new report and returns 201 with generated reportId and duplicate info', async () => {
      const res = await request(app)
        .post('/api/reports')
        .set('X-RoadSense-Installation-Id', 'device-user-1')
        .send(validPayload);

      expect(res.status).toBe(201);
      expect(res.body.ok).toBe(true);
      expect(res.body.reportId).toMatch(/^RS-MHL-[A-Za-z0-9-]+$/);
      expect(res.body.status).toBe('complaint_ready');
      expect(res.body.duplicate).toBeDefined();
      expect(res.body.duplicate.isPossibleDuplicate).toBe(false);
      expect(res.body.requestId).toBeDefined();
    });

    it('creates an unrouted report without location successfully', async () => {
      const unroutedPayload: ReportCreateRequest = {
        ...validPayload,
        location: null,
        routing: {
          status: 'unrouted',
          reason: 'No GPS coordinates attached.',
        },
      };

      const res = await request(app)
        .post('/api/reports')
        .set('X-RoadSense-Installation-Id', 'device-user-1')
        .send(unroutedPayload);

      expect(res.status).toBe(201);
      expect(res.body.ok).toBe(true);
      expect(res.body.reportId).toBeDefined();
    });

    it('rejects malformed payload missing image metadata with 400 IMG_REQUIRED', async () => {
      const badPayload = { ...validPayload, image: undefined };
      const res = await request(app).post('/api/reports').send(badPayload);

      expect(res.status).toBe(400);
      expect(res.body.ok).toBe(false);
      expect(res.body.error.code).toBe('IMG_REQUIRED');
    });

    it('rejects malformed payload missing AI analysis with 400 AI_REQUIRED', async () => {
      const badPayload = { ...validPayload, ai: undefined };
      const res = await request(app).post('/api/reports').send(badPayload);

      expect(res.status).toBe(400);
      expect(res.body.ok).toBe(false);
      expect(res.body.error.code).toBe('AI_REQUIRED');
    });

    it('strictly ignores client-supplied reportId, duplicate, and createdAt overrides', async () => {
      const spoofedPayload = {
        ...validPayload,
        reportId: 'RS-MHL-SPOOFED-ID-123',
        createdAt: '1999-01-01T00:00:00.000Z',
        duplicate: {
          isPossibleDuplicate: false,
          matchedReportId: 'fake',
          distanceMeters: 0,
          reason: 'spoofed',
        },
      };

      const res = await request(app)
        .post('/api/reports')
        .set('X-RoadSense-Installation-Id', 'device-user-1')
        .send(spoofedPayload);

      expect(res.status).toBe(201);
      expect(res.body.reportId).not.toBe('RS-MHL-SPOOFED-ID-123');
      expect(res.body.reportId).toMatch(/^RS-MHL-[A-Za-z0-9-]+$/);
    });

    it('returns 503 DB_UNAVAILABLE when database is unreachable', async () => {
      memoryService.shouldFailWithDbError = true;

      const res = await request(app)
        .post('/api/reports')
        .set('X-RoadSense-Installation-Id', 'device-user-1')
        .send(validPayload);

      expect(res.status).toBe(503);
      expect(res.body.ok).toBe(false);
      expect(res.body.error.code).toBe('DB_UNAVAILABLE');
    });
  });

  describe('GET /api/reports (Public Pothole Library, Anonymity & Filters)', () => {
    it('returns empty array when no reports exist yet', async () => {
      const res = await request(app)
        .get('/api/reports')
        .set('X-RoadSense-Installation-Id', 'fresh-device-zero-reports');

      expect(res.status).toBe(200);
      expect(res.body.ok).toBe(true);
      expect(res.body.reports).toEqual([]);
    });

    it('shares Public Pothole Library across devices with zero PII and supports area & status filtering', async () => {
      // 1. User A creates a report and annotates Sector 70
      const created = await request(app)
        .post('/api/reports')
        .set('X-RoadSense-Installation-Id', 'device-user-A')
        .send(validPayload);

      await request(app)
        .patch(`/api/reports/${created.body.reportId}`)
        .set('X-RoadSense-Installation-Id', 'device-user-A')
        .send({
          complaint: {
            subject: 'Pothole near Sector 70 Market',
            locationNote: 'Sector 70, Mohali',
          },
        });

      // 2. User B on another device sees it in Public Library with zero PII
      const resB = await request(app)
        .get('/api/reports')
        .set('X-RoadSense-Installation-Id', 'device-user-B');

      expect(resB.status).toBe(200);
      expect(resB.body.reports.length).toBe(1);
      expect(resB.body.reports[0].ai.damageType).toBe('pothole');
      expect(resB.body.reports[0].installationId).toBeUndefined();
      expect(resB.body.reports[0].emailTrace?.reporterEmail).toBeUndefined();
      expect(resB.body.reports[0].emailTrace?.reporterBcc).toBeUndefined();

      // 3. Area filter matches Sector 70 and excludes unmatched Phase 7 query
      const areaMatch = await request(app).get('/api/reports?area=Sector+70&status=open');
      expect(areaMatch.status).toBe(200);
      expect(areaMatch.body.reports).toHaveLength(1);

      const areaMiss = await request(app).get('/api/reports?area=Phase+7');
      expect(areaMiss.status).toBe(200);
      expect(areaMiss.body.reports).toHaveLength(0);

      // 4. Status=resolved returns 0 since report is open
      const resolvedOnly = await request(app).get('/api/reports?status=resolved');
      expect(resolvedOnly.status).toBe(200);
      expect(resolvedOnly.body.reports).toHaveLength(0);
    });

    it('blocks citizen PATCH to resolved with 403 AUTHORITY_ONLY_CLOSURE', async () => {
      const createRes = await request(app)
        .post('/api/reports')
        .set('X-RoadSense-Installation-Id', 'device-user-1')
        .send(validPayload);

      const patchRes = await request(app)
        .patch(`/api/reports/${createRes.body.reportId}`)
        .set('X-RoadSense-Installation-Id', 'device-user-1')
        .send({ status: 'resolved' });

      expect(patchRes.status).toBe(403);
      expect(patchRes.body.error.code).toBe('AUTHORITY_ONLY_CLOSURE');
    });

    it('returns 503 DB_UNAVAILABLE if database fails on history retrieval', async () => {
      memoryService.shouldFailWithDbError = true;

      const res = await request(app)
        .get('/api/reports')
        .set('X-RoadSense-Installation-Id', 'device-user-A');

      expect(res.status).toBe(503);
      expect(res.body.ok).toBe(false);
      expect(res.body.error.code).toBe('DB_UNAVAILABLE');
    });
  });

  describe('GET /api/reports/:id', () => {
    it('returns report details for existing report', async () => {
      const createRes = await request(app)
        .post('/api/reports')
        .set('X-RoadSense-Installation-Id', 'device-user-1')
        .send(validPayload);

      const reportId = createRes.body.reportId;

      const detailRes = await request(app).get(`/api/reports/${reportId}`);
      expect(detailRes.status).toBe(200);
      expect(detailRes.body.ok).toBe(true);
      expect(detailRes.body.report.reportId).toBe(reportId);
      expect(detailRes.body.report.image.fileName).toBe('road_photo.jpg');
    });

    it('returns 404 REPORT_NOT_FOUND for non-existent report', async () => {
      const res = await request(app).get('/api/reports/RS-MHL-NONEXISTENT-999');
      expect(res.status).toBe(404);
      expect(res.body.ok).toBe(false);
      expect(res.body.error.code).toBe('REPORT_NOT_FOUND');
    });
  });

  describe('PATCH /api/reports/:id (Milestone 6: Complaint, Handoff & Reference)', () => {
    it('successfully edits complaint draft subject and body', async () => {
      const createRes = await request(app)
        .post('/api/reports')
        .set('X-RoadSense-Installation-Id', 'device-patch-user')
        .send(validPayload);

      const reportId = createRes.body.reportId;

      const patchRes = await request(app)
        .patch(`/api/reports/${reportId}`)
        .set('X-RoadSense-Installation-Id', 'device-patch-user')
        .send({
          complaint: {
            subject: 'Updated Road Damage Subject',
            body: 'Updated citizen complaint narrative with more specifics.',
          },
        });

      expect(patchRes.status).toBe(200);
      expect(patchRes.body.ok).toBe(true);
      expect(patchRes.body.complaint.subject).toBe('Updated Road Damage Subject');
      expect(patchRes.body.complaint.body).toBe('Updated citizen complaint narrative with more specifics.');
      expect(patchRes.body.complaint.isEdited).toBe(true);
    });

    it('rejects empty complaint subject or body with 400 BAD_REQUEST', async () => {
      const createRes = await request(app)
        .post('/api/reports')
        .set('X-RoadSense-Installation-Id', 'device-patch-user')
        .send(validPayload);

      const reportId = createRes.body.reportId;

      const emptySubjectRes = await request(app)
        .patch(`/api/reports/${reportId}`)
        .set('X-RoadSense-Installation-Id', 'device-patch-user')
        .send({ complaint: { subject: '   ' } });

      expect(emptySubjectRes.status).toBe(400);
      expect(emptySubjectRes.body.error.code).toBe('BAD_REQUEST');

      const emptyBodyRes = await request(app)
        .patch(`/api/reports/${reportId}`)
        .set('X-RoadSense-Installation-Id', 'device-patch-user')
        .send({ complaint: { body: '' } });

      expect(emptyBodyRes.status).toBe(400);
      expect(emptyBodyRes.body.error.code).toBe('BAD_REQUEST');
    });

    it('enforces valid lifecycle progression and rejects illegal status transitions', async () => {
      const createRes = await request(app)
        .post('/api/reports')
        .set('X-RoadSense-Installation-Id', 'device-patch-user')
        .send(validPayload);

      const reportId = createRes.body.reportId;

      // 1. Valid: complaint_ready -> review
      const resReview = await request(app)
        .patch(`/api/reports/${reportId}`)
        .set('X-RoadSense-Installation-Id', 'device-patch-user')
        .send({ status: 'review' });
      expect(resReview.status).toBe(200);
      expect(resReview.body.status).toBe('review');

      // 2. Valid: review -> handoff_opened
      const resHandoff = await request(app)
        .patch(`/api/reports/${reportId}`)
        .set('X-RoadSense-Installation-Id', 'device-patch-user')
        .send({
          status: 'handoff_opened',
          submission: {
            channelType: 'portal',
            handoffOpenedAt: new Date().toISOString(),
          },
        });
      expect(resHandoff.status).toBe(200);
      expect(resHandoff.body.status).toBe('handoff_opened');

      // 3. Illegal transition: handoff_opened cannot transition back to created
      const resIllegal = await request(app)
        .patch(`/api/reports/${reportId}`)
        .set('X-RoadSense-Installation-Id', 'device-patch-user')
        .send({ status: 'created' });
      expect(resIllegal.status).toBe(400);
      expect(resIllegal.body.error.code).toBe('BAD_REQUEST');

      // 4. Valid: handoff_opened -> submitted_by_user (user confirmed external submission)
      const resSubmitted = await request(app)
        .patch(`/api/reports/${reportId}`)
        .set('X-RoadSense-Installation-Id', 'device-patch-user')
        .send({
          status: 'submitted_by_user',
          submission: {
            submissionConfirmedByUser: true,
            submissionMethod: 'portal',
            submittedAt: new Date().toISOString(),
          },
        });
      expect(resSubmitted.status).toBe(200);
      expect(resSubmitted.body.status).toBe('submitted_by_user');
      expect(resSubmitted.body.submission.submissionConfirmedByUser).toBe(true);

      // 5. Valid: submitted_by_user -> reference_recorded
      const resRef = await request(app)
        .patch(`/api/reports/${reportId}`)
        .set('X-RoadSense-Installation-Id', 'device-patch-user')
        .send({
          status: 'reference_recorded',
          submission: {
            referenceId: 'MC-MHL-2026-9999',
          },
        });
      expect(resRef.status).toBe(200);
      expect(resRef.body.status).toBe('reference_recorded');
      expect(resRef.body.submission.referenceId).toBe('MC-MHL-2026-9999');
    });

    it('enforces installation isolation: cannot patch report of another installation', async () => {
      const createRes = await request(app)
        .post('/api/reports')
        .set('X-RoadSense-Installation-Id', 'owner-device')
        .send(validPayload);

      const reportId = createRes.body.reportId;

      const patchRes = await request(app)
        .patch(`/api/reports/${reportId}`)
        .set('X-RoadSense-Installation-Id', 'stranger-device')
        .send({ complaint: { subject: 'Hacked Subject' } });

      expect(patchRes.status).toBe(404);
      expect(patchRes.body.ok).toBe(false);
      expect(patchRes.body.error.code).toBe('REPORT_NOT_FOUND');
    });

    it('returns 503 DB_UNAVAILABLE when database is unreachable during patch', async () => {
      const createRes = await request(app)
        .post('/api/reports')
        .set('X-RoadSense-Installation-Id', 'device-user-patch-fail')
        .send(validPayload);

      const reportId = createRes.body.reportId;

      memoryService.shouldFailWithDbError = true;

      const patchRes = await request(app)
        .patch(`/api/reports/${reportId}`)
        .set('X-RoadSense-Installation-Id', 'device-user-patch-fail')
        .send({ complaint: { subject: 'New Subject' } });

      expect(patchRes.status).toBe(503);
      expect(patchRes.body.ok).toBe(false);
      expect(patchRes.body.error.code).toBe('DB_UNAVAILABLE');
    });
  });
});
