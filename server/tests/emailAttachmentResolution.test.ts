/**
 * Automated Tests for Strict Authority-Only Inbound Email Closure & Reporter PII Purge.
 *
 * Covers:
 * 1. Matched authority reply passing ALL 4 gates (unique SHA-256, mandatory EXIF GPS <= 20m,
 *    full-frame YOLOv8 0 cavities):
 *    - Transitions report directly to `resolved` with `source: 'authority_email_verified'`.
 *    - Forwards after-repair photo + verification summary to citizen email.
 *    - Permanently purges `emailTrace.reporterEmail` & `reporterBcc` after dispatch.
 * 2. Matched authority reply with byte-identical before-photo -> `IDENTICAL_EVIDENCE_REJECTED`.
 * 3. Strict EXIF/20m/YOLO gates & citizen block:
 *    - Missing EXIF GPS -> `AUTHORITY_EXIF_REQUIRED`
 *    - EXIF GPS > 20m -> `AUTHORITY_LOCATION_MISMATCH`
 *    - Residual YOLO cavities -> `RESIDUAL_DAMAGE_DETECTED`
 *    - Citizen `PATCH` / closure HTTP attempt -> `403 AUTHORITY_ONLY_CLOSURE`
 * 4. Unmatched incoming email quarantined in `unmatchedEmails`.
 * 5. Regular text-only reply forwards via `gmail-provider` without closing or purging email.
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

  it('1. ingests valid clean after-repair photo passing all 4 gates, transitions to resolved, forwards photo, and purges reporterEmail PII', async () => {
    const beforeBytes = Buffer.from('BEFORE-POTHOLE-ORIGINAL-JPEG-BYTES-1234567890');
    const beforeSha = crypto.createHash('sha256').update(beforeBytes).digest('hex');

    // Valid distinct JPEG-like bytes carrying EXIF GPS inside Mohali Sector 70 (<= 20m away)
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
    const citizenEmail = 'resident.mohali@roadsense.test';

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
        reporterBcc: citizenEmail,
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
      .field('from', 'onlydemo2112@gmail.com')
      .field('body', 'Patching completed at Sector 70 intersection. Attached after-repair photo.')
      .attach('attachment', afterRepairBytes, {
        filename: 'after_repair_sector70.jpg',
        contentType: 'image/jpeg',
      });

    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.reportStatus).toBe('resolved');
    expect(res.body.attachmentOutcome?.processed).toBe(true);
    expect(res.body.attachmentOutcome?.statusTransitionedTo).toBe('resolved');

    // Verify all 4 gates metadata, imageId storage, & audit trail
    expect(mockDoc.status).toBe('resolved');
    expect(mockDoc.resolution?.verificationStatus).toBe('verified');
    expect(mockDoc.resolution?.afterPhoto?.imageId).toMatch(/^IMG-/);
    expect(mockDoc.resolution?.location?.source).toBe('exif');
    expect(mockDoc.resolution?.location?.distanceFromOriginalMeters).toBeLessThanOrEqual(20);
    expect(mockDoc.resolution?.opticalInspection?.potholesDetected).toBe(0);
    expect(mockDoc.resolutionAuditTrail).toHaveLength(1);
    expect(mockDoc.resolutionAuditTrail[0].action).toBe('RESOLUTION_VERIFIED');
    expect(mockDoc.resolutionAuditTrail[0].source).toBe('authority_email_verified');

    // Verify citizen notification includes attached photo + honest optical summary + privacy purge notice
    const notifications = getDemoEmailProvider().getNotifications();
    const citizenMsg = notifications.find((n) => n.to === citizenEmail);
    expect(citizenMsg).toBeDefined();
    expect(citizenMsg!.attachments).toHaveLength(1);
    expect(citizenMsg!.attachments![0].filename).toBe('after_repair_sector70.jpg');
    expect(citizenMsg!.attachments![0].content.equals(afterRepairBytes)).toBe(true);
    expect(citizenMsg!.body).toContain('0 visible surface cavities');
    expect(citizenMsg!.body).toContain('does not certify subsurface asphalt compaction');
    expect(citizenMsg!.body).not.toContain('Mode Notice: DEMO AUTHORITY INBOX — TEST MODE');

    // Verify reporter email PII was purged from DB record after closure email dispatch
    expect(mockDoc.emailTrace.reporterEmail).toBeUndefined();
    expect(mockDoc.emailTrace.reporterBcc).toBeUndefined();
  });

  it('2. rejects byte-identical before-photo in authority email reply with IDENTICAL_EVIDENCE_REJECTED and preserves reporter email while open', async () => {
    const beforeBytes = Buffer.from('IDENTICAL-BEFORE-PHOTO-BYTES-SHOULD-BE-REJECTED');
    const beforeSha = crypto.createHash('sha256').update(beforeBytes).digest('hex');
    const reportId = generateReportId();
    const citizenEmail = 'citizen.antifraud@roadsense.test';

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
      .field('from', 'onlydemo2112@gmail.com')
      .field('body', 'Attaching repair photo.')
      .attach('attachment', beforeBytes, {
        filename: 'reused_before_photo.jpg',
        contentType: 'image/jpeg',
      });

    expect(res.status).toBe(200);
    expect(res.body.reportStatus).toBe('submitted_by_user');
    expect(res.body.attachmentOutcome?.processed).toBe(false);
    expect(res.body.attachmentOutcome?.rejectedCode).toBe('IDENTICAL_EVIDENCE_REJECTED');

    // Status did NOT advance and reporter email stays until closed
    expect(mockDoc.status).toBe('submitted_by_user');
    expect(mockDoc.resolution).toBeUndefined();
    expect(mockDoc.resolutionAuditTrail).toHaveLength(1);
    expect(mockDoc.resolutionAuditTrail[0].action).toBe('RESOLUTION_REJECTED');
    expect(mockDoc.resolutionAuditTrail[0].notes).toContain('IDENTICAL_EVIDENCE_REJECTED');
    expect(mockDoc.emailTrace.reporterEmail).toBe(citizenEmail);

    // Citizen email warns about rejection and does NOT attach rejected photo
    const notifications = getDemoEmailProvider().getNotifications();
    const citizenMsg = notifications.find((n) => n.to === citizenEmail);
    expect(citizenMsg).toBeDefined();
    expect(citizenMsg!.attachments).toBeUndefined();
    expect(citizenMsg!.body).toContain('IDENTICAL_EVIDENCE_REJECTED');
  });

  it('3. enforces AUTHORITY_EXIF_REQUIRED, 20m AUTHORITY_LOCATION_MISMATCH, RESIDUAL_DAMAGE_DETECTED, and 403 AUTHORITY_ONLY_CLOSURE', async () => {
    vi.spyOn(dbConnection, 'isDBConnected').mockReturnValue(true);

    const beforeBytes = Buffer.from('ORIGINAL-DAMAGE-BYTES-STRICT-GATES-TEST');
    const reportId = generateReportId();

    const makeMockDoc = () => ({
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
      emailTrace: { status: 'EMAIL_SENT', reporterEmail: 'keep.open@roadsense.test', sendReporterCopy: true },
      resolutionAuditTrail: [],
      save: vi.fn().mockResolvedValue(true),
    });

    // 3a. Missing EXIF GPS -> AUTHORITY_EXIF_REQUIRED
    const docNoExif: any = makeMockDoc();
    vi.spyOn(ReportModel, 'findOne').mockResolvedValue(docNoExif);
    const noExifBytes = Buffer.from('DISTINCT-REPAIR-PHOTO-WITHOUT-EXIF-GPS-BYTES');
    const noExifRes = await request(app)
      .post('/api/email/simulate-reply')
      .field('reportId', reportId)
      .field('from', 'onlydemo2112@gmail.com')
      .field('body', 'Attached repair photo without EXIF.')
      .attach('attachment', noExifBytes, { filename: 'no_exif.jpg', contentType: 'image/jpeg' });

    expect(noExifRes.body.attachmentOutcome?.rejectedCode).toBe('AUTHORITY_EXIF_REQUIRED');
    expect(docNoExif.status).toBe('submitted_by_user');
    expect(docNoExif.emailTrace.reporterEmail).toBe('keep.open@roadsense.test');

    // 3b. EXIF GPS > 20m (~155m away) -> AUTHORITY_LOCATION_MISMATCH
    const docFar: any = makeMockDoc();
    vi.spyOn(ReportModel, 'findOne').mockResolvedValue(docFar);
    const farExifHeader = Buffer.from(
      createSyntheticExifJpeg({ latitude: 30.706, longitude: 76.7179, altitude: 312 })
    );
    const farBytes = Buffer.concat([farExifHeader, Buffer.from('FAR-AWAY-ROAD-PHOTO')]);
    const farRes = await request(app)
      .post('/api/email/simulate-reply')
      .field('reportId', reportId)
      .field('from', 'onlydemo2112@gmail.com')
      .field('body', 'Photo from another street.')
      .attach('attachment', farBytes, { filename: 'far_road.jpg', contentType: 'image/jpeg' });

    expect(farRes.body.attachmentOutcome?.rejectedCode).toBe('AUTHORITY_LOCATION_MISMATCH');
    expect(docFar.status).toBe('submitted_by_user');

    // 3c. Residual YOLO damage (> 0 cavities) -> RESIDUAL_DAMAGE_DETECTED
    const docResidual: any = makeMockDoc();
    vi.spyOn(ReportModel, 'findOne').mockResolvedValue(docResidual);
    const nearExifHeader = Buffer.from(
      createSyntheticExifJpeg({ latitude: 30.70465, longitude: 76.71792, altitude: 312 })
    );
    const damagedAfterBytes = Buffer.concat([nearExifHeader, Buffer.from('INCOMPLETE-REPAIR-PHOTO')]);
    const resolutionService = getResolutionService();
    vi.spyOn((resolutionService as any).yoloProvider, 'analyzeRoadImage').mockResolvedValue({
      analysis: {
        image_quality: 'acceptable',
        assessment: 'damaged',
        damage_type: 'pothole',
        severity: null,
        description: 'Residual pothole detected.',
        reason: 'Pothole still open.',
        detection_count: 1,
        boxes: [{ x1: 10, y1: 10, x2: 50, y2: 50, confidence: 0.72, class: 'pothole' }],
        model_confidence: 0.72,
      },
      meta: {
        provider: 'local-yolo',
        model: 'pothole_yolov8.pt',
        schemaVersion: '1.0',
        promptVersion: '1.0',
        imageWidth: 640,
        imageHeight: 480,
      },
    });

    const resDamaged = await request(app)
      .post('/api/email/simulate-reply')
      .field('reportId', reportId)
      .field('from', 'onlydemo2112@gmail.com')
      .field('body', 'Repair done.')
      .attach('attachment', damagedAfterBytes, { filename: 'still_broken.jpg', contentType: 'image/jpeg' });

    expect(resDamaged.body.attachmentOutcome?.rejectedCode).toBe('RESIDUAL_DAMAGE_DETECTED');
    expect(docResidual.status).toBe('submitted_by_user');
    expect(docResidual.rejectedResolution).toBeDefined();
    expect(docResidual.rejectedResolution?.rejectedCode).toBe('RESIDUAL_DAMAGE_DETECTED');
    expect(docResidual.rejectedResolution?.imageId).toMatch(/^IMG-/);
    expect(docResidual.rejectedResolution?.potholesDetected).toBe(1);
    expect(docResidual.rejectedResolution?.confidence).toBeCloseTo(0.72, 2);
    expect(docResidual.rejectedResolution?.boxes).toHaveLength(1);
    expect(docResidual.rejectedResolution?.width).toBe(640);
    expect(docResidual.rejectedResolution?.height).toBe(480);

    // 3d. Citizen / public HTTP closure attempt -> 403 AUTHORITY_ONLY_CLOSURE
    const citizenPatch = await request(app)
      .patch(`/api/reports/${reportId}`)
      .set('X-RoadSense-Installation-Id', installationId)
      .send({ status: 'resolved' });
    expect(citizenPatch.status).toBe(403);
    expect(citizenPatch.body.error.code).toBe('AUTHORITY_ONLY_CLOSURE');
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
    const ingestSpy = vi.spyOn(getResolutionService(), 'ingestAuthorityEmailResolution');

    const res = await request(app).post('/api/email/sync-replies').send({});

    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.matchedCount).toBe(0);
    expect(res.body.unmatchedCount).toBe(1);
    expect(res.body.updatedReports).toHaveLength(0);
    expect(res.body.attachmentResults).toHaveLength(0);
    expect(findOneSpy).not.toHaveBeenCalled();
    expect(ingestSpy).not.toHaveBeenCalled();
  });

  it('5. regression: forwards citizen notification via active gmail-provider in POST /api/email/simulate-reply', async () => {
    const reportId = generateReportId();
    const citizenEmail = 'citizen.gmail.test@roadsense.test';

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
        from: 'onlydemo2112@gmail.com',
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
