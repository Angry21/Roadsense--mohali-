/**
 * Automated Tests for Inbound Email Attachment Resolution & Gmail Forwarding Regression.
 *
 * Covers:
 * 1. Matched authority reply with valid clean after-repair photo:
 *    - Runs SHA-256 check, EXIF GPS proximity check, and local YOLOv8 optical check.
 *    - Transitions report to `resolution_submitted` (NEVER auto-closes to `resolved`).
 *    - Records immutable audit entry with `source: 'email_reply'`.
 *    - Forwards after-repair photo + optical summary to citizen email.
 * 2. Matched authority reply with byte-identical before-photo:
 *    - Rejects with `IDENTICAL_EVIDENCE_REJECTED`.
 *    - Does NOT transition to `resolution_submitted`; logs anti-fraud rejection in audit trail.
 * 3. Direct PATCH to `resolved` after email-ingested photo:
 *    - Strictly blocked with `400 RESOLUTION_NOT_VERIFIED` until human verification completes.
 * 4. Unmatched incoming email with image attachment:
 *    - Remains quarantined in `unmatchedEmails` and never modifies any report.
 * 5. Regression test for `gmail-provider` live forwarding check in `/api/email/simulate-reply`.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import request from 'supertest';
import crypto from 'crypto';
import { createSyntheticExifJpeg } from '@roadsense/shared';
import { app } from '../src/index.js';
import { ReportModel } from '../src/models/Report.js';
import { getResolutionService } from '../src/services/resolutionService.js';
import { MongoPersistenceService, generateReportId } from '../src/services/reportPersistence.js';
import * as dbConnection from '../src/db/connection.js';
import {
  getDemoEmailProvider,
  setEmailProvider,
  type EmailProvider,
} from '../src/services/email/index.js';

describe('Inbound Email Attachment Resolution & Forwarding Safeguards', () => {
  const installationId = 'test-inst-email-resolution-01';

  beforeEach(() => {
    vi.restoreAllMocks();
    const demo = getDemoEmailProvider();
    demo.clear();
    setEmailProvider(demo);
  });

  afterEach(() => {
    setEmailProvider(null);
    vi.restoreAllMocks();
  });

  it('1. ingests valid clean after-repair photo from matched authority reply, moves to resolution_submitted (not resolved), and forwards photo + optical summary', async () => {
    const beforeBytes = Buffer.from('BEFORE-POTHOLE-ORIGINAL-JPEG-BYTES-1234567890');
    const beforeSha = crypto.createHash('sha256').update(beforeBytes).digest('hex');

    // Valid distinct JPEG-like bytes carrying EXIF GPS inside Mohali Sector 70
    const exifHeader = Buffer.from(
      createSyntheticExifJpeg({
        latitude: 30.70462,
        longitude: 76.71792,
        altitude: 312,
        captureDate: '2026-12-04T11:00:00.000Z',
      })
    );
    const afterRepairBytes = Buffer.concat([
      exifHeader.subarray(0, exifHeader.length - 2),
      Buffer.from('CLEAN-AFTER-REPAIR-FLUSH-BITUMEN-ASPHALT-PATCH-2026'),
      Buffer.from([0xff, 0xd9]),
    ]);

    const reportId = generateReportId();
    const citizenEmail = 'resident.mohali@example.com';

    const mockDoc: any = {
      reportId,
      installationId,
      status: 'submitted_by_user',
      image: {
        fileName: 'before_pothole.jpg',
        mimeType: 'image/jpeg',
        sizeBytes: beforeBytes.length,
        sha256: beforeSha,
      },
      location: {
        type: 'Point',
        coordinates: [76.7179, 30.7046],
      },
      routing: {
        status: 'routed',
        authorityId: 'mc-mohali',
        authorityName: 'Municipal Corporation SAS Nagar (Mohali)',
      },
      emailThreadId: `RS-THREAD-${reportId}`,
      emailMessageId: `<RS-MSG-${reportId}@demo>`,
      emailTrace: {
        status: 'EMAIL_SENT',
        reporterEmail: citizenEmail,
        sendReporterCopy: true,
      },
      resolutionAuditTrail: [],
      save: vi.fn().mockResolvedValue(true),
    };

    vi.spyOn(ReportModel, 'findOne').mockResolvedValue(mockDoc);

    // Mock local YOLO optical check on after-repair photo -> 0 visible cavities
    const resolutionService = getResolutionService();
    vi.spyOn((resolutionService as any).yoloProvider, 'analyzeRoadImage').mockResolvedValue({
      analysis: {
        image_quality: 'acceptable',
        assessment: 'undamaged',
        damage_type: null,
        severity: null,
        description: 'Clean smooth asphalt surface.',
        reason: 'No cavities detected.',
        detection_count: 0,
        boxes: [],
        model_confidence: 0,
      },
      meta: {
        provider: 'local-yolo',
        model: 'pothole_yolov8.pt',
        schemaVersion: '1.0',
        promptVersion: '1.0',
      },
    });

    const res = await request(app)
      .post('/api/email/simulate-reply')
      .field('reportId', reportId)
      .field('body', 'Patching completed at Sector 70 intersection. Attached after-repair photo.')
      .attach('attachment', afterRepairBytes, {
        filename: 'after_repair_sector70.jpg',
        contentType: 'image/jpeg',
      });

    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.reportStatus).toBe('resolution_submitted');
    expect(res.body.reportStatus).not.toBe('resolved');
    expect(res.body.attachmentOutcome?.processed).toBe(true);
    expect(res.body.attachmentOutcome?.statusTransitionedTo).toBe('resolution_submitted');

    // Verify resolution metadata, EXIF GPS proximity (< 150m), optical check & audit trail
    expect(mockDoc.status).toBe('resolution_submitted');
    expect(mockDoc.resolution?.verificationStatus).toBe('pending_review');
    expect(mockDoc.resolution?.location?.source).toBe('exif');
    expect(mockDoc.resolution?.location?.distanceFromOriginalMeters).toBeLessThanOrEqual(15);
    expect(mockDoc.resolution?.opticalInspection?.potholesDetected).toBe(0);
    expect(mockDoc.resolutionAuditTrail).toHaveLength(1);
    expect(mockDoc.resolutionAuditTrail[0].action).toBe('RESOLUTION_SUBMITTED');
    expect(mockDoc.resolutionAuditTrail[0].source).toBe('email_reply');

    // Verify citizen notification includes attached photo + honest optical summary + demo label
    const notifications = getDemoEmailProvider().getNotifications();
    const citizenMsg = notifications.find((n) => n.to === citizenEmail);
    expect(citizenMsg).toBeDefined();
    expect(citizenMsg!.attachments).toHaveLength(1);
    expect(citizenMsg!.attachments![0].filename).toBe('after_repair_sector70.jpg');
    expect(citizenMsg!.attachments![0].content.equals(afterRepairBytes)).toBe(true);
    expect(citizenMsg!.body).toContain('After-repair photo received from authority');
    expect(citizenMsg!.body).toContain('0 visible surface cavities');
    expect(citizenMsg!.body).toContain('does not certify asphalt compaction');
    expect(citizenMsg!.body).toContain('DEMO AUTHORITY INBOX');
  });

  it('2. rejects byte-identical before-photo in authority email reply with IDENTICAL_EVIDENCE_REJECTED and keeps status unadvanced', async () => {
    const beforeBytes = Buffer.from('IDENTICAL-BEFORE-PHOTO-BYTES-SHOULD-BE-REJECTED');
    const beforeSha = crypto.createHash('sha256').update(beforeBytes).digest('hex');
    const reportId = generateReportId();
    const citizenEmail = 'citizen.antifraud@example.com';

    const mockDoc: any = {
      reportId,
      installationId,
      status: 'submitted_by_user',
      image: {
        fileName: 'before_pothole.jpg',
        mimeType: 'image/jpeg',
        sha256: beforeSha,
      },
      location: {
        type: 'Point',
        coordinates: [76.7179, 30.7046],
      },
      emailTrace: {
        status: 'EMAIL_SENT',
        reporterEmail: citizenEmail,
        sendReporterCopy: true,
      },
      resolutionAuditTrail: [],
      save: vi.fn().mockResolvedValue(true),
    };

    vi.spyOn(ReportModel, 'findOne').mockResolvedValue(mockDoc);

    const res = await request(app)
      .post('/api/email/simulate-reply')
      .field('reportId', reportId)
      .field('body', 'Attaching repair photo.')
      .attach('attachment', beforeBytes, {
        filename: 'reused_before_photo.jpg',
        contentType: 'image/jpeg',
      });

    expect(res.status).toBe(200);
    expect(res.body.reportStatus).toBe('submitted_by_user');
    expect(res.body.attachmentOutcome?.processed).toBe(false);
    expect(res.body.attachmentOutcome?.rejectedCode).toBe('IDENTICAL_EVIDENCE_REJECTED');

    // Status did NOT transition to resolution_submitted or resolved
    expect(mockDoc.status).toBe('submitted_by_user');
    expect(mockDoc.resolution).toBeUndefined();
    expect(mockDoc.resolutionAuditTrail).toHaveLength(1);
    expect(mockDoc.resolutionAuditTrail[0].action).toBe('RESOLUTION_REJECTED');
    expect(mockDoc.resolutionAuditTrail[0].source).toBe('email_reply');
    expect(mockDoc.resolutionAuditTrail[0].notes).toContain('IDENTICAL_EVIDENCE_REJECTED');

    // Citizen email warns about rejection and does NOT attach rejected photo
    const notifications = getDemoEmailProvider().getNotifications();
    const citizenMsg = notifications.find((n) => n.to === citizenEmail);
    expect(citizenMsg).toBeDefined();
    expect(citizenMsg!.attachments).toBeUndefined();
    expect(citizenMsg!.body).toContain('IDENTICAL_EVIDENCE_REJECTED');
  });

  it('3. blocks direct PATCH to resolved with RESOLUTION_NOT_VERIFIED after email-ingested photo until human verification', async () => {
    vi.spyOn(dbConnection, 'isDBConnected').mockReturnValue(true);

    const beforeBytes = Buffer.from('ORIGINAL-DAMAGE-BYTES-CLOSURE-TEST');
    const afterBytes = Buffer.from('DISTINCT-REPAIR-PHOTO-BYTES-FROM-EMAIL-REPLY');
    const reportId = generateReportId();

    const mockDoc: any = {
      reportId,
      installationId,
      status: 'submitted_by_user',
      image: {
        fileName: 'before.jpg',
        sha256: crypto.createHash('sha256').update(beforeBytes).digest('hex'),
      },
      location: {
        type: 'Point',
        coordinates: [76.7179, 30.7046],
      },
      emailTrace: { status: 'EMAIL_SENT', sendReporterCopy: false },
      resolutionAuditTrail: [],
      save: vi.fn().mockResolvedValue(true),
    };

    vi.spyOn(ReportModel, 'findOne').mockResolvedValue(mockDoc);
    const resolutionService = getResolutionService();
    vi.spyOn((resolutionService as any).yoloProvider, 'analyzeRoadImage').mockResolvedValue({
      analysis: {
        image_quality: 'acceptable',
        assessment: 'undamaged',
        damage_type: null,
        severity: null,
        description: 'Clean asphalt.',
        reason: 'Zero potholes.',
        detection_count: 0,
        boxes: [],
        model_confidence: 0,
      },
      meta: { provider: 'local-yolo', model: 'pothole_yolov8.pt', schemaVersion: '1.0', promptVersion: '1.0' },
    });

    await request(app)
      .post('/api/email/simulate-reply')
      .field('reportId', reportId)
      .field('body', 'Repair completed.')
      .attach('attachment', afterBytes, {
        filename: 'after_repair.jpg',
        contentType: 'image/jpeg',
      });

    expect(mockDoc.status).toBe('resolution_submitted');

    // Direct bypass PATCH to 'resolved' must fail with RESOLUTION_NOT_VERIFIED
    const persistence = new MongoPersistenceService();
    await expect(
      persistence.patchReport(reportId, { status: 'resolved' }, installationId)
    ).rejects.toThrow('after-repair resolution evidence must be reviewed and verified first');

    // Human verification unlocks final `resolved` status cleanly
    const verifyRes = await request(app)
      .post(`/api/reports/${reportId}/verify-resolution`)
      .set('X-RoadSense-Installation-Id', installationId)
      .send({
        action: 'verify',
        verifiedBy: 'Executive Engineer SAS Nagar',
        performedByRole: 'official',
        verificationNotes: 'Site patch inspected and approved.',
      });

    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.status).toBe('resolved');
    expect(mockDoc.resolutionAuditTrail).toHaveLength(2);
    expect(mockDoc.resolutionAuditTrail[1].action).toBe('RESOLUTION_VERIFIED');
  });

  it('4. quarantines unmatched incoming email with image attachment without modifying any report', async () => {
    const demoProvider = getDemoEmailProvider();
    demoProvider.enqueueIncomingReply({
      from: 'random.contractor@example.com',
      to: 'onlydemo2112@gmail.com',
      subject: 'General road maintenance update without ticket reference',
      body: 'Here is a photo of some asphalt work.',
      attachments: [
        {
          filename: 'stray_photo.jpg',
          content: Buffer.from('STRAY-ATTACHMENT-BYTES-1234567890'),
          contentType: 'image/jpeg',
        },
      ],
    });

    const findOneSpy = vi.spyOn(ReportModel, 'findOne');
    const submitSpy = vi.spyOn(getResolutionService(), 'submitResolutionEvidence');

    const res = await request(app).post('/api/email/sync-replies').send({});

    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.matchedCount).toBe(0);
    expect(res.body.unmatchedCount).toBe(1);
    expect(res.body.updatedReports).toHaveLength(0);
    expect(res.body.attachmentResults).toHaveLength(0);
    expect(findOneSpy).not.toHaveBeenCalled();
    expect(submitSpy).not.toHaveBeenCalled();
  });

  it('5. regression: forwards citizen notification via active gmail-provider in POST /api/email/simulate-reply', async () => {
    const reportId = generateReportId();
    const citizenEmail = 'citizen.gmail.test@example.com';

    const mockDoc: any = {
      reportId,
      installationId,
      status: 'submitted_by_user',
      routing: { authorityName: 'Municipal Corporation SAS Nagar (Mohali)' },
      emailThreadId: `RS-THREAD-${reportId}`,
      emailMessageId: `<RS-MSG-${reportId}@gmail.com>`,
      emailTrace: {
        status: 'EMAIL_SENT',
        reporterEmail: citizenEmail,
        sendReporterCopy: true,
      },
      save: vi.fn().mockResolvedValue(true),
    };
    vi.spyOn(ReportModel, 'findOne').mockResolvedValue(mockDoc);

    const sendNotificationSpy = vi.fn().mockResolvedValue({ messageId: '<gmail-fwd-123@gmail.com>' });
    const fakeGmailProvider: EmailProvider = {
      name: 'gmail-provider',
      sendComplaint: vi.fn(),
      sendNotification: sendNotificationSpy,
      getMessage: vi.fn().mockResolvedValue(null),
      getThread: vi.fn().mockResolvedValue([]),
      syncReplies: vi.fn().mockResolvedValue({ matchedReplies: [], unmatchedEmails: [] }),
    };
    setEmailProvider(fakeGmailProvider);

    const res = await request(app)
      .post('/api/email/simulate-reply')
      .send({
        reportId,
        body: 'Engineering inspection scheduled within 48 hours.',
      });

    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.forwardedToCitizen).toBe(true);
    expect(sendNotificationSpy).toHaveBeenCalledTimes(1);
    expect(sendNotificationSpy.mock.calls[0][0].to).toBe(citizenEmail);
    expect(sendNotificationSpy.mock.calls[0][0].subject).toContain(reportId);
  });
});
