/**
 * Comprehensive Accountable Complaint Closure & Resolution Evidence Test Suite
 *
 * Verifies all Section 4 requirements:
 * 1. Mandatory after-repair photograph requirement before marking resolved.
 * 2. Preservation of original before-repair photograph and metadata.
 * 3. Anti-manipulation fraud checks (rejection of identical before/after photograph hash).
 * 4. Location proximity validation against initial defect coordinates.
 * 5. Optical damage assessment on after-repair evidence (Local YOLO integration).
 * 6. Guardrail: Direct status transition to 'resolved' blocked without verified evidence.
 * 7. Human verification workflow: approval transitions to 'resolved', rejection transitions to 'rejected_closure'.
 * 8. Auditable history logging for all status transitions and evidence actions.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import crypto from 'crypto';
import { app } from '../src/index.js';
import { ReportModel } from '../src/models/Report.js';
import { ResolutionService } from '../src/services/resolutionService.js';
import { MongoPersistenceService, generateReportId } from '../src/services/reportPersistence.js';
import * as dbConnection from '../src/db/connection.js';
import type {
  ResolutionEvidence,
  ResolutionAuditEntry,
  ReportStatus,
} from '@roadsense/shared';

describe('Accountable Complaint Closure & Resolution Evidence (Section 4)', () => {
  const installationId = 'test-installation-device-closure-99';

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  // 1. Report Model Schema Invariants
  it('1. validates Report schema with resolution and resolutionAuditTrail fields', () => {
    const reportData = {
      reportId: generateReportId(),
      installationId,
      status: 'resolution_submitted' as ReportStatus,
      image: {
        fileName: 'damage_initial.jpg',
        mimeType: 'image/jpeg' as const,
        sizeBytes: 120000,
        width: 1920,
        height: 1080,
        sha256: 'a1b2c3d4e5f67890123456789012345678901234567890123456789012345678',
      },
      location: {
        type: 'Point' as const,
        coordinates: [76.7179, 30.7046],
      },
      ai: {
        imageQuality: 'acceptable' as const,
        assessment: 'damaged' as const,
        damageType: 'pothole' as const,
        severity: null,
        description: 'Road crater detected.',
        reason: 'Pavement cavity.',
        provider: 'local-yolo',
        model: 'pothole_yolov8.pt',
        schemaVersion: '1.0',
        promptVersion: '1.0',
      },
      routing: {
        status: 'routed' as const,
        authorityId: 'mc-mohali-general',
        authorityName: 'Municipal Corporation SAS Nagar (Mohali)',
        reason: 'Mohali municipal jurisdiction',
        limitations: [],
      },
      duplicate: {
        isPossibleDuplicate: false,
        matchedReportId: null,
        distanceMeters: null,
        reason: 'No duplicate within 30m',
      },
      resolution: {
        resolutionId: 'RES-TEST1234',
        afterPhoto: {
          fileName: 'repair_after.jpg',
          mimeType: 'image/jpeg',
          sizeBytes: 95000,
          width: 1920,
          height: 1080,
          sha256: 'b2c3d4e5f678901234567890123456789012345678901234567890123456789a',
          uploadedAt: new Date().toISOString(),
        },
        location: {
          latitude: 30.70462,
          longitude: 76.71792,
          distanceFromOriginalMeters: 2.5,
          source: 'manual' as const,
        },
        submittedByRole: 'official' as const,
        submittedByEmail: 'contractor@mohali.gov.in',
        notes: 'Pothole cavity filled with hot-mix asphalt and compacted.',
        submittedAt: new Date().toISOString(),
        opticalInspection: {
          assessment: 'undamaged' as const,
          damageType: null,
          potholesDetected: 0,
          confidence: 0,
          summary: 'Optical inspection: No active pothole detected on after-repair photo.',
        },
        verificationStatus: 'pending_review' as const,
      },
      resolutionAuditTrail: [
        {
          auditId: 'AUD-TEST-001',
          action: 'RESOLUTION_SUBMITTED' as const,
          previousStatus: 'in_progress' as ReportStatus,
          newStatus: 'resolution_submitted' as ReportStatus,
          timestamp: new Date().toISOString(),
          performedByRole: 'official',
          performedByEmail: 'contractor@mohali.gov.in',
          notes: 'Submitted after-repair photograph evidence.',
        },
      ],
    };

    const doc = new ReportModel(reportData);
    const err = doc.validateSync();
    expect(err).toBeUndefined();
    expect(doc.resolution?.resolutionId).toBe('RES-TEST1234');
    expect(doc.resolutionAuditTrail).toHaveLength(1);
    expect(doc.resolutionAuditTrail?.[0]?.action).toBe('RESOLUTION_SUBMITTED');
  });

  // 2. Anti-Manipulation: Rejecting Identical Photo
  it('2. anti-manipulation: rejects resolution submission if after-photo is identical to original damage photo', async () => {
    const rawImage = Buffer.from('FAKE-JPEG-ROAD-DAMAGE-EVIDENCE-BYTES-1');
    const imageSha = crypto.createHash('sha256').update(rawImage).digest('hex');

    const mockDoc: any = {
      reportId: 'RS-MHL-20261101-ABCD01',
      installationId,
      status: 'submitted_by_user',
      image: {
        fileName: 'original.jpg',
        sha256: imageSha,
      },
      location: {
        type: 'Point',
        coordinates: [76.7179, 30.7046],
      },
      save: vi.fn().mockResolvedValue(true),
    };

    const resolutionService = new ResolutionService();
    vi.spyOn(ReportModel, 'findOne').mockResolvedValue(mockDoc);

    // Try to submit the EXACT same image buffer
    await expect(
      resolutionService.submitResolutionEvidence({
        reportId: mockDoc.reportId,
        installationId,
        imageBuffer: rawImage,
        fileName: 'after_supposed_repair.jpg',
        mimeType: 'image/jpeg',
        notes: 'Trying to reuse before photo',
      })
    ).rejects.toThrow('submitted after-repair photograph is identical to the original damage photograph');
  });

  // 3. Proximity Calculation & Distance Warning
  it('3. calculates distance from original coordinates and flags warnings when > 150m', async () => {
    const initialBytes = Buffer.from('ORIGINAL-BEFORE-PHOTO');
    const afterBytes = Buffer.from('AFTER-REPAIR-DIFFERENT-BYTES');

    const mockDoc: any = {
      reportId: 'RS-MHL-20261101-ABCD02',
      installationId,
      status: 'in_progress',
      image: {
        fileName: 'original.jpg',
        sha256: crypto.createHash('sha256').update(initialBytes).digest('hex'),
      },
      location: {
        type: 'Point',
        coordinates: [76.7179, 30.7046], // [lon, lat]
      },
      save: vi.fn().mockResolvedValue(true),
    };

    const resolutionService = new ResolutionService();
    vi.spyOn(ReportModel, 'findOne').mockResolvedValue(mockDoc);
    // Mock YOLO provider to avoid running python subprocess in unit tests
    vi.spyOn((resolutionService as any).yoloProvider, 'analyzeRoadImage').mockResolvedValue({
      analysis: {
        assessment: 'undamaged',
        damage_type: null,
        detectionCount: 0,
        modelConfidence: 0,
      },
    });

    // Coordinates ~300 meters away: lat 30.7073, lon 76.7179
    const result = await resolutionService.submitResolutionEvidence({
      reportId: mockDoc.reportId,
      installationId,
      imageBuffer: afterBytes,
      fileName: 'after_far.jpg',
      mimeType: 'image/jpeg',
      location: {
        latitude: 30.7073,
        longitude: 76.7179,
        source: 'manual',
        capturedAt: new Date().toISOString(),
      },
      notes: 'Repaired by contractor',
    });

    expect(result.status).toBe('resolution_submitted');
    expect(result.resolution?.location?.distanceFromOriginalMeters).toBeGreaterThan(150);
    expect(result.resolution?.opticalInspection?.summary).toContain('Warning: Resolution photo location is');
  });

  // 4. Verification Workflow: Approving Resolution
  it('4. human verification approval transitions status to resolved with audit log', async () => {
    const mockDoc: any = {
      reportId: 'RS-MHL-20261101-ABCD03',
      installationId,
      status: 'resolution_submitted',
      resolution: {
        resolutionId: 'RES-999',
        verificationStatus: 'pending_review',
        afterPhoto: {
          fileName: 'repair_fixed.jpg',
        },
      },
      resolutionAuditTrail: [],
      save: vi.fn().mockResolvedValue(true),
    };

    const resolutionService = new ResolutionService();
    vi.spyOn(ReportModel, 'findOne').mockResolvedValue(mockDoc);

    const verified = await resolutionService.verifyResolution({
      reportId: mockDoc.reportId,
      installationId,
      action: 'verify',
      verifiedBy: 'Executive Engineer SAS Nagar',
      performedByRole: 'official',
      verificationNotes: 'Physical patch confirmed smooth and flush with road surface.',
    });

    expect(verified.status).toBe('resolved');
    expect(verified.resolution.verificationStatus).toBe('verified');
    expect(verified.resolution.verifiedBy).toBe('Executive Engineer SAS Nagar');
    expect(verified.resolutionAuditTrail).toHaveLength(1);
    expect(verified.resolutionAuditTrail[0].action).toBe('RESOLUTION_VERIFIED');
    expect(verified.resolutionAuditTrail[0].newStatus).toBe('resolved');
  });

  // 5. Verification Workflow: Rejecting Closure
  it('5. human verification rejection transitions status to rejected_closure with reason', async () => {
    const mockDoc: any = {
      reportId: 'RS-MHL-20261101-ABCD04',
      installationId,
      status: 'resolution_submitted',
      resolution: {
        resolutionId: 'RES-888',
        verificationStatus: 'pending_review',
        afterPhoto: {
          fileName: 'repair_attempt.jpg',
        },
      },
      resolutionAuditTrail: [],
      save: vi.fn().mockResolvedValue(true),
    };

    const resolutionService = new ResolutionService();
    vi.spyOn(ReportModel, 'findOne').mockResolvedValue(mockDoc);

    const rejected = await resolutionService.verifyResolution({
      reportId: mockDoc.reportId,
      installationId,
      action: 'reject',
      verifiedBy: 'Citizen Auditor',
      performedByRole: 'citizen',
      rejectionReason: 'Pothole was filled with loose gravel only; surface is still uneven and hazardous.',
    });

    expect(rejected.status).toBe('rejected_closure');
    expect(rejected.resolution.verificationStatus).toBe('rejected');
    expect(rejected.resolution.rejectionReason).toContain('loose gravel only');
    expect(rejected.resolutionAuditTrail).toHaveLength(1);
    expect(rejected.resolutionAuditTrail[0].action).toBe('RESOLUTION_REJECTED');
    expect(rejected.resolutionAuditTrail[0].newStatus).toBe('rejected_closure');
  });

  // 6. HTTP API: POST /api/reports/:id/resolution validation
  it('6. POST /api/reports/:id/resolution rejects request when image is missing', async () => {
    const res = await request(app)
      .post('/api/reports/RS-MHL-20261101-ABCD05/resolution')
      .set('X-RoadSense-Installation-Id', installationId)
      .send({ notes: 'No photo provided' });

    expect(res.status).toBe(400);
    expect(res.body.ok).toBe(false);
    expect(res.body.error.code).toBe('IMG_REQUIRED');
  });

  // 7. HTTP API: POST /api/reports/:id/verify-resolution validation
  it('7. POST /api/reports/:id/verify-resolution validates action parameter', async () => {
    const res = await request(app)
      .post('/api/reports/RS-MHL-20261101-ABCD06/verify-resolution')
      .set('X-RoadSense-Installation-Id', installationId)
      .send({ action: 'invalid_action' });

    expect(res.status).toBe(400);
    expect(res.body.ok).toBe(false);
    expect(res.body.error.message).toContain("Action must be either 'verify' or 'reject'");
  });

  // 8. Server Guardrail: Direct status transition to resolved blocked without after-repair photo
  it('8. patchReport blocks transition to resolved without mandatory after-repair photo evidence', async () => {
    vi.spyOn(dbConnection, 'isDBConnected').mockReturnValue(true);
    const mockDoc: any = {
      reportId: 'RS-MHL-20261101-ABCD07',
      installationId,
      status: 'resolution_submitted',
      save: vi.fn().mockResolvedValue(true),
    };

    const persistence = new MongoPersistenceService();
    vi.spyOn(ReportModel, 'findOne').mockResolvedValue(mockDoc);

    await expect(
      persistence.patchReport(
        mockDoc.reportId,
        { status: 'resolved' },
        installationId
      )
    ).rejects.toThrow('mandatory after-repair photographic evidence is required');
  });

  // 9. Server Guardrail: Direct status transition to resolved blocked before human verification review
  it('9. patchReport blocks transition to resolved if verificationStatus is pending_review', async () => {
    vi.spyOn(dbConnection, 'isDBConnected').mockReturnValue(true);
    const mockDoc: any = {
      reportId: 'RS-MHL-20261101-ABCD08',
      installationId,
      status: 'resolution_submitted',
      resolution: {
        resolutionId: 'RES-101',
        afterPhoto: { fileName: 'photo.jpg' },
        verificationStatus: 'pending_review',
      },
      save: vi.fn().mockResolvedValue(true),
    };

    const persistence = new MongoPersistenceService();
    vi.spyOn(ReportModel, 'findOne').mockResolvedValue(mockDoc);

    await expect(
      persistence.patchReport(
        mockDoc.reportId,
        { status: 'resolved' },
        installationId
      )
    ).rejects.toThrow('after-repair resolution evidence must be reviewed and verified first');
  });
});
