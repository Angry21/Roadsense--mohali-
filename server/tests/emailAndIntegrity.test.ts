/**
 * Comprehensive Verification Tests for RoadSense Mohali
 *
 * Covers all 21 data integrity, YOLO pipeline, persistent sub-object ID,
 * authoritative image evidence storage, civic routing traceability, email dispatch,
 * demo authority isolation, and authority reply matching invariants.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import request from 'supertest';
import crypto from 'crypto';
import { app } from '../src/index.js';
import { ReportModel } from '../src/models/Report.js';
import { generateReportId } from '../src/services/reportPersistence.js';
import {
  storeImageBuffer,
  getImageBuffer,
  getImageMeta,
} from '../src/services/imageStorage.js';
import {
  getAuthorityRecipient,
  getDemoEmailProvider,
  getEmailProvider,
} from '../src/services/email/index.js';
import { LocalYOLOProvider } from '../src/services/ai/LocalYOLOProvider.js';
import { generateComplaintDraft } from '@roadsense/shared';
import { haversineDistanceMeters } from '../src/services/duplicateDetection.js';

describe('RoadSense Data Integrity & Email Automation Verification (Phase 22)', () => {
  // ─── 1. Real YOLO Model Identifier & Architecture ────────────────────────
  it('1. verifies LocalYOLOProvider identifies as local-yolo with pothole_yolov8.pt', () => {
    const provider = new LocalYOLOProvider();
    expect(provider.name).toBe('local-yolo');
    expect(provider.model).toBe('pothole_yolov8.pt');
    expect(provider.model).not.toBe('mock-vision-v1');
  });

  // ─── 2. Zero False Severity Claims ─────────────────────────────────────────
  it('2. verifies that optical detection does not invent civil engineering severity', () => {
    // In RoadSense, optical pothole detection identifies the presence of surface damage.
    // It does not claim structural millimeter depth or invent false severity ratings.
    const complaint = generateComplaintDraft({
      reportId: 'RS-MHL-20261008-A1B2',
      damageType: 'pothole',
      severity: null, // As produced by LocalYOLOProvider
      description: 'Localized asphalt surface void detected by YOLOv8 optical vision.',
      routing: {
        status: 'routed',
        authorityId: 'mc-mohali-roads',
        authorityName: 'Municipal Corporation SAS Nagar (Mohali)',
        reason: 'Within municipal limits',
        limitations: [],
      },
    });

    expect(complaint.subject).toBe('Road Damage Complaint – Pothole – RS-MHL-20261008-A1B2');
    expect(complaint.body).not.toContain('Severity: High');
    expect(complaint.body).not.toContain('Severity: Critical');
    expect(complaint.body).toContain('RS-MHL-20261008-A1B2');
  });

  // ─── 3. Persistent Report ID Canonical Format ──────────────────────────────
  it('3. generates persistent Report IDs matching RS-MHL-YYYYMMDD-XXXXX format', () => {
    const reportId = generateReportId();
    const regex = /^RS-MHL-\d{8}-[A-F0-9]{4,6}$/;
    expect(reportId).toMatch(regex);

    // Verify uniqueness across 100 generations
    const ids = new Set(Array.from({ length: 100 }, () => generateReportId()));
    expect(ids.size).toBe(100);
  });

  // ─── 4. Sub-Object Persistent ID Linkage Invariant ──────────────────────────
  it('4. enforces persistent sub-object IDs (imageId, analysisId, locationId, routingId, complaintId)', () => {
    const docData = {
      reportId: generateReportId(),
      installationId: 'test-inst-uuid-1',
      status: 'complaint_ready' as const,
      imageId: `IMG-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
      analysisId: `ANL-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
      locationId: `LOC-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
      routingId: `RTG-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
      complaintId: `CMP-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
      duplicateCheckId: `DUP-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
      image: {
        fileName: 'full_frame_evidence.jpg',
        mimeType: 'image/jpeg' as const,
        sizeBytes: 154200,
        width: 1920,
        height: 1080,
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
        description: 'Optical pothole detected.',
        reason: 'Cavity in pavement.',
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
        limitations: ['Does not prove exact ownership'],
      },
      duplicate: {
        isPossibleDuplicate: false,
        matchedReportId: null,
        distanceMeters: null,
        reason: 'No duplicate within 30m',
      },
    };

    const doc = new ReportModel(docData);
    const validationError = doc.validateSync();
    expect(validationError).toBeUndefined();

    expect(doc.imageId).toMatch(/^IMG-[A-F0-9]{8}$/);
    expect(doc.analysisId).toMatch(/^ANL-[A-F0-9]{8}$/);
    expect(doc.locationId).toMatch(/^LOC-[A-F0-9]{8}$/);
    expect(doc.routingId).toMatch(/^RTG-[A-F0-9]{8}$/);
    expect(doc.complaintId).toMatch(/^CMP-[A-F0-9]{8}$/);
    expect(doc.duplicateCheckId).toMatch(/^DUP-[A-F0-9]{8}$/);
  });

  // ─── 5. Authoritative Image Evidence Storage & Retrieval ───────────────────
  it('5. stores uncropped source image binary and calculates matching SHA-256', async () => {
    const rawBytes = Buffer.from('TEST-UNCROPPED-IMAGE-FULL-FRAME-RAW-PAYLOAD');
    const expectedSha = crypto.createHash('sha256').update(rawBytes).digest('hex');

    const stored = storeImageBuffer(rawBytes, 'image/jpeg', 'road_test.jpg');
    expect(stored.imageId).toMatch(/^IMG-[A-F0-9]{8,10}$/);
    expect(stored.sha256).toBe(expectedSha);
    expect(stored.sizeBytes).toBe(rawBytes.length);

    // Retrieve via service
    const retrievedBuffer = getImageBuffer(stored.imageId);
    expect(retrievedBuffer).not.toBeNull();
    expect(retrievedBuffer!.equals(rawBytes)).toBe(true);

    // Retrieve via HTTP endpoint GET /api/images/:id
    const res = await request(app).get(`/api/images/${stored.imageId}`);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('image/jpeg');
    expect(res.headers['etag']).toBe(`"${expectedSha}"`);
    expect(res.body).toEqual(rawBytes);
  });

  it('5b. returns 404 for unknown image ID', async () => {
    const res = await request(app).get('/api/images/IMG-NONEXISTENT');
    expect(res.status).toBe(404);
    expect(res.body.ok).toBe(false);
  });

  // ─── 6. Demo Authority Recipient & Distinction Invariant ───────────────────
  it('6. distinguishes Demo Authority inbox from official municipal authority', async () => {
    const recipient = getAuthorityRecipient();
    expect(recipient).toBeDefined();
    expect(recipient.email).toBeDefined();

    if (recipient.mode === 'demo') {
      expect(recipient.isOfficial).toBe(false);
      expect(recipient.label).toContain('Demo Authority Inbox');
    } else {
      expect(recipient.isOfficial).toBe(true);
    }

    // Endpoint test
    const res = await request(app).get('/api/email/authority-recipient');
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.recipient).toEqual(recipient);
  });

  // ─── 7. Citizen Reporter Copy Consent Validation ───────────────────────────
  it('7. rejects reporter copy request when email is missing or invalid', async () => {
    const fakeReportId = generateReportId();

    // Mock Report in DB
    vi.spyOn(ReportModel, 'findOne').mockResolvedValueOnce({
      reportId: fakeReportId,
      image: { fileName: 'test.jpg', mimeType: 'image/jpeg' },
      complaint: { body: 'Test complaint' },
      save: vi.fn().mockResolvedValue(true),
    } as any);

    // Request with sendReporterCopy: true but invalid email
    const res = await request(app)
      .post(`/api/reports/${fakeReportId}/submit-email`)
      .send({
        sendReporterCopy: true,
        reporterEmail: 'not-an-email',
      });

    expect(res.status).toBe(400);
    expect(res.body.ok).toBe(false);
    expect(res.body.error.code).toBe('BAD_REQUEST');
  });

  // ─── 8. Demo Email Provider Dispatch & Inbound Reply Matching ──────────────
  it('8. dispatches email and creates traceable thread ID and message ID', async () => {
    const demoProvider = getDemoEmailProvider();
    const reportId = generateReportId();

    const sendResult = await demoProvider.sendComplaint({
      reportId,
      recipient: 'roadsense.mohali.demo@gmail.com',
      reporterEmail: 'citizen@example.com',
      sendReporterCopy: true,
      subject: `Road damage report — ${reportId}`,
      body: 'Pothole in Sector 70, Mohali.',
      attachment: {
        filename: 'pothole.jpg',
        content: Buffer.from('fake-pothole-image'),
        contentType: 'image/jpeg',
      },
    });

    expect(sendResult.messageId).toContain(reportId);
    expect(sendResult.threadId).toMatch(/^RS-THREAD-[a-f0-9]+$/);
    expect(sendResult.recipient).toBe('roadsense.mohali.demo@gmail.com');
    expect(sendResult.bcc).toBe('citizen@example.com');
    expect(sendResult.cc).toBeUndefined();
    expect(sendResult.provider).toBe('demo-email-provider');
  });

  // ─── 9. Multi-Rule Inbound Reply Matching Engine ───────────────────────────
  it('9. matches incoming reply by threadId, inReplyTo, or reportId in subject', async () => {
    const demoProvider = getDemoEmailProvider();
    const targetReportId = generateReportId();

    // First send complaint so thread is established in demo mailbox
    const sent = await demoProvider.sendComplaint({
      reportId: targetReportId,
      recipient: 'roadsense.mohali.demo@gmail.com',
      subject: `Road damage report — ${targetReportId}`,
      body: 'Pothole report evidence.',
      sendReporterCopy: false,
    });

    // Enqueue an incoming reply matching by threadId
    demoProvider.enqueueIncomingReply({
      from: 'grievance.cell@mcmohali.punjab.gov.in',
      to: 'roadsense.mohali.demo@gmail.com',
      subject: `Re: Road damage report — ${targetReportId}`,
      body: `Acknowledged grievance for ${targetReportId}. Engineering team assigned.`,
      threadId: sent.threadId,
    });

    const syncResult = await demoProvider.syncReplies();
    expect(syncResult.matchedReplies.length).toBeGreaterThanOrEqual(1);

    const match = syncResult.matchedReplies.find((r) => r.reportId === targetReportId);
    expect(match).toBeDefined();
    expect(match!.sender).toBe('grievance.cell@mcmohali.punjab.gov.in');
    expect(match!.body).toContain(targetReportId);
  });

  // ─── 10. Unmatched Reply Safety Invariant ──────────────────────────────────
  it('10. keeps unrelated or unmatched emails in unmatched list without linking to reports', async () => {
    const demoProvider = getDemoEmailProvider();

    // Enqueue email with no matching thread or Report ID pattern
    demoProvider.enqueueIncomingReply({
      from: 'spam@unrelated-domain.com',
      to: 'roadsense.mohali.demo@gmail.com',
      subject: 'Special offer on road paving equipment',
      body: 'Buy asphalt repair kits today at discount.',
    });

    const syncResult = await demoProvider.syncReplies();
    const unmatched = syncResult.unmatchedEmails.find((u) =>
      u.subject.includes('Special offer')
    );
    expect(unmatched).toBeDefined();
    expect(unmatched!.subject).toBe('Special offer on road paving equipment');

    // Invariant: Unmatched emails are never attributed to arbitrary reports
    const arbitraryMatch = syncResult.matchedReplies.find((m) =>
      m.subject.includes('Special offer')
    );
    expect(arbitraryMatch).toBeUndefined();
  });

  // ─── 11. Email Failure Invariant: Does NOT Mark as Sent ─────────────────────
  it('11. marks status as EMAIL_FAILED when provider throws, and does NOT set submitted_by_user', async () => {
    const fakeReportId = generateReportId();
    let savedStatus: string | null = null;
    let savedEmailTrace: any = null;

    const mockDoc = {
      reportId: fakeReportId,
      status: 'complaint_ready',
      image: { fileName: 'test.jpg', mimeType: 'image/jpeg' },
      complaint: { body: 'Test complaint' },
      save: vi.fn().mockImplementation(async function () {
        savedStatus = this.status;
        savedEmailTrace = this.emailTrace;
      }),
    };

    vi.spyOn(ReportModel, 'findOne').mockResolvedValueOnce(mockDoc as any);

    // Mock EmailProvider failure
    const emailProvider = getEmailProvider();
    vi.spyOn(emailProvider, 'sendComplaint').mockRejectedValueOnce(
      new Error('SMTP connection timeout (504)')
    );

    const res = await request(app)
      .post(`/api/reports/${fakeReportId}/submit-email`)
      .send({
        sendReporterCopy: false,
      });

    expect(res.status).toBe(502);
    expect(res.body.ok).toBe(false);
    expect(res.body.error.code).toBe('EMAIL_DELIVERY_FAILED');

    // Invariant check on saved document
    expect(savedStatus).toBe('complaint_ready'); // NOT changed to 'submitted_by_user'
    expect(savedEmailTrace?.status).toBe('EMAIL_FAILED');
  });

  // ─── 12. Haversine Distance Calculation Invariant ──────────────────────────
  it('12. calculates real physical distance in meters rather than hardcoded distance', () => {
    // Mohali Sector 70 (30.7046, 76.7179) to nearby point ~22m away
    const lat1 = 30.7046;
    const lon1 = 76.7179;
    const lat2 = 30.7048; // offset north ~22.2 meters
    const lon2 = 76.7179;

    const dist = haversineDistanceMeters(lat1, lon1, lat2, lon2);
    expect(dist).toBeGreaterThan(20);
    expect(dist).toBeLessThan(25);
    expect(Math.round(dist)).toBe(22);
  });

  // ─── 13. Location Source Provenance Invariant ──────────────────────────────
  it('13. validates canonical locationSource enum values in database schema', () => {
    const validSources = ['EXIF_GPS', 'MANUAL_MAP_PIN', 'CURRENT_DEVICE_GPS', 'UNROUTED'];

    for (const source of validSources) {
      const doc = new ReportModel({
        reportId: generateReportId(),
        installationId: 'test-inst',
        status: 'complaint_ready',
        locationSource: source,
        image: { fileName: 'test.jpg', mimeType: 'image/jpeg', sizeBytes: 100, width: 100, height: 100 },
        ai: {
          imageQuality: 'acceptable',
          assessment: 'damaged',
          damageType: 'pothole',
          severity: null,
          description: 'test',
          reason: 'test',
          provider: 'local-yolo',
          model: 'pothole_yolov8.pt',
          schemaVersion: '1.0',
          promptVersion: '1.0',
        },
        routing: {
          status: 'routed',
          authorityId: 'mc-mohali',
          authorityName: 'MC Mohali',
          reason: 'test',
          limitations: [],
        },
        duplicate: { isPossibleDuplicate: false, matchedReportId: null, distanceMeters: null, reason: 'none' },
      });

      expect(doc.validateSync()).toBeUndefined();
    }
  });

  // ─── 14. Citizen Response Forwarding Invariant (Section 16) ────────────────
  it('14. forwards authority response to citizen reporter when citizen opted into copy', async () => {
    const demoProvider = getDemoEmailProvider();
    demoProvider.clear();
    const targetReportId = generateReportId();
    // Use the demo citizen BCC address rather than citizen.reporter@example.com
    const citizenBccEmail = 'onlydemo2112+citizen@gmail.com';

    // Mock DB doc with citizen email saved in reporterBcc
    const mockDoc = {
      reportId: targetReportId,
      emailThreadId: 'RS-THREAD-TEST123',
      emailMessageId: '<RS-MSG-TEST123@demo>',
      emailTrace: {
        status: 'EMAIL_SENT',
        recipient: 'onlydemo2112@gmail.com',
        reporterBcc: citizenBccEmail,
        reporterEmail: citizenBccEmail,
        sendReporterCopy: true,
      },
      save: vi.fn().mockResolvedValue(true),
    };

    vi.spyOn(ReportModel, 'findOne').mockResolvedValue(mockDoc as any);

    // Invariant: Before authority replies, zero forwarded notifications exist
    expect(demoProvider.getNotifications().length).toBe(0);

    const res = await request(app)
      .post('/api/email/simulate-reply')
      .send({
        reportId: targetReportId,
        body: 'Your complaint has been received for demonstration purposes. The reported road location has been noted for review.',
      });

    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.forwardedToCitizen).toBe(true);

    // Invariant: The citizen BCC email receives the forwarded response ONLY when authority has replied
    const notifications = demoProvider.getNotifications();
    expect(notifications.length).toBeGreaterThanOrEqual(1);
    const forwarded = notifications.find((n) => n.to === citizenBccEmail);
    expect(forwarded).toBeDefined();
    expect(forwarded!.subject).toContain('Official Government Response');
    expect(forwarded!.subject).toContain(targetReportId);
    expect(forwarded!.body).toContain('This is an official reply from the government authority');
    expect(forwarded!.body).toContain('This response is being forwarded to you by RoadSense');
    expect(forwarded!.body).toContain('Your complaint has been received for demonstration purposes.');
  });
});
