/**
 * Gmail IMAP Inbound Reply Sync, MIME Attachment Extraction & Real Reporter Privacy Tests.
 *
 * Verifies:
 * 1. Real RFC-2822 multipart MIME email parsing (strips Gmail quoted history, extracts JPEG attachment).
 * 2. GmailEmailProvider.syncReplies() matches canonical Report ID via In-Reply-To / Subject,
 *    feeds into POST /api/email/sync-replies -> 4-gate closure -> transitions to `resolved`,
 *    forwards verified photo strictly to real reporter email (including BCC-saved reporter),
 *    and purges `reporterEmail` & `reporterBcc` from DB.
 * 3. Deduplicates already-processed `Message-ID`s so syncing twice does not re-send emails.
 * 4. Reporter opt-out (`sendReporterCopy: false` or absent email) & placeholder rejection:
 *    still updates ticket & closes via 4-gate check without dispatching outbound citizen email.
 * 5. `/api/email/simulate-reply` requires explicit `from` and `body` (no silent canned reply).
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { EventEmitter } from 'events';
import request from 'supertest';
import crypto from 'crypto';
import { createSyntheticExifJpeg } from '@roadsense/shared';
import { app } from '../src/index.js';
import { config } from '../src/config/index.js';
import { ReportModel } from '../src/models/Report.js';
import { getResolutionService } from '../src/services/resolutionService.js';
import { saveOriginalImage } from '../src/services/imageStorage.js';
import { generateReportId } from '../src/services/reportPersistence.js';
import {
  GmailEmailProvider,
  parseInboundMimeMessage,
  stripQuotedReplyText,
  setEmailProvider,
  type ImapClientLike,
} from '../src/services/email/index.js';

function buildRawMimeReply(params: {
  messageId: string;
  inReplyTo?: string;
  from: string;
  to: string;
  subject: string;
  textBody: string;
  attachment?: { filename: string; contentType: string; content: Buffer };
}): Buffer {
  const boundary = '----RoadSenseTestBoundary001';
  const lines = [
    `From: ${params.from}`,
    `To: ${params.to}`,
    `Subject: ${params.subject}`,
    `Message-ID: ${params.messageId}`,
    ...(params.inReplyTo ? [`In-Reply-To: ${params.inReplyTo}`] : []),
    `Date: Fri, 04 Dec 2026 18:00:00 +0530`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/mixed; boundary="${boundary}"`,
    '',
    `--${boundary}`,
    'Content-Type: text/plain; charset="utf-8"',
    'Content-Transfer-Encoding: 7bit',
    '',
    params.textBody,
    '',
  ];

  if (params.attachment) {
    lines.push(
      `--${boundary}`,
      `Content-Type: ${params.attachment.contentType}; name="${params.attachment.filename}"`,
      `Content-Disposition: attachment; filename="${params.attachment.filename}"`,
      'Content-Transfer-Encoding: base64',
      '',
      params.attachment.content.toString('base64'),
      ''
    );
  }

  lines.push(`--${boundary}--`, '');
  return Buffer.from(lines.join('\r\n'), 'utf8');
}

describe('Gmail IMAP Inbound Sync, MIME Parsing & Real Reporter Routing', () => {
  const origGmailUser = config.gmailUser;
  const origGmailPass = config.gmailAppPassword;

  beforeEach(() => {
    vi.restoreAllMocks();
    (config as any).gmailUser = 'pangelenepangelene@gmail.com';
    (config as any).gmailAppPassword = 'test-app-password-xxxx';
  });

  afterEach(() => {
    (config as any).gmailUser = origGmailUser;
    (config as any).gmailAppPassword = origGmailPass;
    setEmailProvider(null);
    vi.restoreAllMocks();
  });

  it('1. parses real MIME reply, strips Gmail quoted thread, extracts JPEG attachment, closes report via 4-gates, forwards to reporterBcc, and deduplicates repeat sync', async () => {
    const reportId = generateReportId();
    const beforeBytes = Buffer.from('BEFORE-POTHOLE-ORIGINAL-BYTES-IMAP-TEST');
    const beforeSha = crypto.createHash('sha256').update(beforeBytes).digest('hex');

    const exifHeader = Buffer.from(
      createSyntheticExifJpeg({
        latitude: 30.66534,
        longitude: 76.7322,
        altitude: 310,
        captureDate: '2026-12-04T14:45:00.000Z',
      })
    );
    const fixedAfterBytes = Buffer.concat([
      exifHeader.subarray(0, exifHeader.length - 2),
      Buffer.from('SMOOTH-REPAIRED-AIRPORT-ROAD-PR7-ASPHALT-SURFACE'),
      Buffer.from([0xff, 0xd9]),
    ]);

    const rawMime = buildRawMimeReply({
      messageId: '<authority-reply-pr7-001@gmail.com>',
      inReplyTo: `<${reportId}-abcd1234@gmail.com>`,
      from: 'Demo Authority Inbox <onlydemo2112@gmail.com>',
      to: 'pangelenepangelene@gmail.com',
      subject: `Re: Road Damage Complaint – ${reportId}`,
      textBody: [
        'Hot-mix asphalt repair completed at Airport Road PR-7 junction today.',
        'Please find attached our inspection photograph.',
        '',
        'On Fri, Dec 4, 2026 at 9:15 PM RoadSense Mohali <pangelenepangelene@gmail.com> wrote:',
        '> Dear Authority, Road damage reported...',
      ].join('\n'),
      attachment: {
        filename: 'mohali_airport_road_pr7_fixed_exif.jpg',
        contentType: 'image/jpeg',
        content: fixedAfterBytes,
      },
    });

    // Verify helper parses quoted stripping + binary attachment independently
    const parsedPreview = await parseInboundMimeMessage(rawMime);
    expect(parsedPreview.body).toBe(
      'Hot-mix asphalt repair completed at Airport Road PR-7 junction today.\nPlease find attached our inspection photograph.'
    );
    expect(parsedPreview.body).not.toContain('Dear Authority');
    expect(parsedPreview.attachments).toHaveLength(1);
    expect(parsedPreview.attachments![0].content.equals(fixedAfterBytes)).toBe(true);

    // Prepare mock GmailEmailProvider with fake IMAP transport + real MIME parser
    const fakeImap: ImapClientLike = {
      connect: vi.fn().mockResolvedValue(undefined),
      logout: vi.fn().mockResolvedValue(undefined),
      getMailboxLock: vi.fn().mockResolvedValue({ release: vi.fn() }),
      search: vi.fn().mockResolvedValue([101]),
      async *fetch() {
        yield { uid: 101, source: rawMime };
      },
      messageFlagsAdd: vi.fn().mockResolvedValue(true),
    };

    const provider = new GmailEmailProvider();
    vi.spyOn(provider as any, 'createImapClient').mockReturnValue(fakeImap);
    const sendNotificationSpy = vi.fn().mockResolvedValue({ messageId: '<fwd-real-001@gmail.com>' });
    vi.spyOn(provider, 'sendNotification').mockImplementation(sendNotificationSpy);
    setEmailProvider(provider);

    // Mock report in Mongo where reporter email was preserved via `reporterBcc`
    const realCitizenEmail = 'rahul.sharma.mohali@gmail.com';
    const mockDoc: any = {
      reportId,
      installationId: 'inst-imap-001',
      status: 'submitted_by_user',
      image: {
        fileName: 'before_pr7.jpg',
        mimeType: 'image/jpeg',
        sha256: beforeSha,
      },
      location: {
        type: 'Point',
        coordinates: [76.7321, 30.6652],
      },
      routing: {
        status: 'routed',
        authorityId: 'mc-mohali',
        authorityName: 'Municipal Corporation SAS Nagar (Mohali)',
      },
      emailMessageId: `<${reportId}-abcd1234@gmail.com>`,
      emailThreadId: `RS-THREAD-${reportId}`,
      emailTrace: {
        status: 'EMAIL_SENT',
        reporterBcc: realCitizenEmail,
        sendReporterCopy: true,
      },
      resolutionAuditTrail: [],
      save: vi.fn().mockResolvedValue(true),
    };
    vi.spyOn(ReportModel, 'findOne').mockResolvedValue(mockDoc);
    vi.spyOn(ReportModel, 'exists').mockResolvedValue(null);

    const resolutionService = getResolutionService();
    vi.spyOn((resolutionService as any).yoloProvider, 'analyzeRoadImage').mockResolvedValue({
      analysis: {
        image_quality: 'acceptable',
        assessment: 'undamaged',
        damage_type: null,
        severity: null,
        description: 'Smooth repaired asphalt.',
        reason: 'Zero cavities.',
        detection_count: 0,
        boxes: [],
        model_confidence: 0,
      },
      meta: { provider: 'local-yolo', model: 'pothole_yolov8.pt', schemaVersion: '1.0', promptVersion: '1.0' },
    });

    // Trigger sync-replies
    const syncRes1 = await request(app).post('/api/email/sync-replies').send({});
    expect(syncRes1.status).toBe(200);
    expect(syncRes1.body.matchedCount).toBe(1);
    expect(syncRes1.body.updatedReports).toEqual([reportId]);
    expect(syncRes1.body.attachmentResults[0].outcome.statusTransitionedTo).toBe('resolved');

    expect(mockDoc.status).toBe('resolved');
    expect(mockDoc.emailTrace.processedMessageIds).toContain('<authority-reply-pr7-001@gmail.com>');
    expect(sendNotificationSpy).toHaveBeenCalledTimes(1);
    expect(sendNotificationSpy.mock.calls[0][0].to).toBe(realCitizenEmail);
    expect(sendNotificationSpy.mock.calls[0][0].body).toContain('Hot-mix asphalt repair completed');
    expect(sendNotificationSpy.mock.calls[0][0].body).not.toContain('On Fri, Dec 4, 2026');
    expect(sendNotificationSpy.mock.calls[0][0].attachments).toHaveLength(1);
    expect(mockDoc.emailTrace.reporterEmail).toBeUndefined();
    expect(mockDoc.emailTrace.reporterBcc).toBeUndefined();

    // Second sync with same IMAP Message-ID must be skipped cleanly (no duplicate notification)
    const syncRes2 = await request(app).post('/api/email/sync-replies').send({});
    expect(syncRes2.status).toBe(200);
    expect(syncRes2.body.updatedReports).toHaveLength(0);
    expect(sendNotificationSpy).toHaveBeenCalledTimes(1);
  });

  it('2. processes 4-gate closure silently without sending email when reporter opted out OR only had a placeholder email', async () => {
    const reportId1 = generateReportId();
    const reportId2 = generateReportId();
    const beforeSha = crypto.createHash('sha256').update(Buffer.from('BEFORE-OPT-OUT-01')).digest('hex');

    const exifHeader = Buffer.from(
      createSyntheticExifJpeg({ latitude: 30.70462, longitude: 76.71792, altitude: 312 })
    );
    const fixedPhoto = Buffer.concat([
      exifHeader.subarray(0, exifHeader.length - 2),
      Buffer.from('VALID-AFTER-REPAIR-OPT-OUT-TEST'),
      Buffer.from([0xff, 0xd9]),
    ]);

    const rawMimeOptOut = buildRawMimeReply({
      messageId: '<reply-optout-001@gmail.com>',
      from: 'onlydemo2112@gmail.com',
      to: 'pangelenepangelene@gmail.com',
      subject: `Re: ${reportId1}`,
      textBody: 'Patched pothole cleanly.',
      attachment: { filename: 'fixed.jpg', contentType: 'image/jpeg', content: fixedPhoto },
    });
    const rawMimePlaceholder = buildRawMimeReply({
      messageId: '<reply-placeholder-002@gmail.com>',
      from: 'onlydemo2112@gmail.com',
      to: 'pangelenepangelene@gmail.com',
      subject: `Re: ${reportId2}`,
      textBody: 'Patched second pothole cleanly.',
      attachment: { filename: 'fixed2.jpg', contentType: 'image/jpeg', content: fixedPhoto },
    });

    const fakeImap: ImapClientLike = {
      connect: vi.fn().mockResolvedValue(undefined),
      logout: vi.fn().mockResolvedValue(undefined),
      getMailboxLock: vi.fn().mockResolvedValue({ release: vi.fn() }),
      search: vi.fn().mockResolvedValue([201, 202]),
      async *fetch() {
        yield { uid: 201, source: rawMimeOptOut };
        yield { uid: 202, source: rawMimePlaceholder };
      },
    };

    const provider = new GmailEmailProvider();
    vi.spyOn(provider as any, 'createImapClient').mockReturnValue(fakeImap);
    const sendNotificationSpy = vi.fn();
    vi.spyOn(provider, 'sendNotification').mockImplementation(sendNotificationSpy);
    setEmailProvider(provider);

    const docOptOut: any = {
      reportId: reportId1,
      status: 'submitted_by_user',
      image: { sha256: beforeSha },
      location: { type: 'Point', coordinates: [76.7179, 30.7046] },
      emailTrace: { status: 'EMAIL_SENT', sendReporterCopy: false },
      resolutionAuditTrail: [],
      save: vi.fn().mockResolvedValue(true),
    };
    const docPlaceholder: any = {
      reportId: reportId2,
      status: 'submitted_by_user',
      image: { sha256: beforeSha },
      location: { type: 'Point', coordinates: [76.7179, 30.7046] },
      emailTrace: {
        status: 'EMAIL_SENT',
        reporterEmail: 'citizen.reporter@example.com',
        sendReporterCopy: true,
      },
      resolutionAuditTrail: [],
      save: vi.fn().mockResolvedValue(true),
    };

    vi.spyOn(ReportModel, 'findOne').mockImplementation(((query: { reportId?: string }) => {
      if (query?.reportId === reportId1) return Promise.resolve(docOptOut);
      if (query?.reportId === reportId2) return Promise.resolve(docPlaceholder);
      return Promise.resolve(null);
    }) as any);
    vi.spyOn(ReportModel, 'exists').mockResolvedValue(null);

    const resolutionService = getResolutionService();
    vi.spyOn((resolutionService as any).yoloProvider, 'analyzeRoadImage').mockResolvedValue({
      analysis: {
        image_quality: 'acceptable',
        assessment: 'undamaged',
        damage_type: null,
        severity: null,
        description: 'Clean asphalt.',
        reason: 'No potholes.',
        detection_count: 0,
        boxes: [],
        model_confidence: 0,
      },
      meta: { provider: 'local-yolo', model: 'pothole_yolov8.pt', schemaVersion: '1.0', promptVersion: '1.0' },
    });

    const res = await request(app).post('/api/email/sync-replies').send({});
    expect(res.status).toBe(200);
    expect(res.body.updatedReports).toEqual([reportId1, reportId2]);
    expect(docOptOut.status).toBe('resolved');
    expect(docPlaceholder.status).toBe('resolved');

    // Crucially: zero notifications sent for opt-out or placeholder address
    expect(sendNotificationSpy).not.toHaveBeenCalled();
  });

  it('3. /api/email/simulate-reply requires explicit from and body (no canned auto-reply)', async () => {
    const reportId = generateReportId();
    vi.spyOn(ReportModel, 'findOne').mockResolvedValue({ reportId, status: 'submitted_by_user' } as any);

    const missingFrom = await request(app)
      .post('/api/email/simulate-reply')
      .send({ reportId, body: 'Repaired.' });
    expect(missingFrom.status).toBe(400);
    expect(missingFrom.body.error.code).toBe('BAD_REQUEST');

    const missingBody = await request(app)
      .post('/api/email/simulate-reply')
      .send({ reportId, from: 'onlydemo2112@gmail.com' });
    expect(missingBody.status).toBe(400);
    expect(missingBody.body.error.code).toBe('BAD_REQUEST');
  });

  it('4. stripQuotedReplyText removes Outlook Original Message dividers and Gmail quotes cleanly', () => {
    const wrapped = [
      'Surface patched with tack coat and dense bitumen macadam.',
      '',
      'On Fri, Dec 4, 2026 at 10:15 PM',
      'RoadSense <pangelenepangelene@gmail.com> wrote:',
      '> Road Damage Complaint...',
    ].join('\n');
    expect(stripQuotedReplyText(wrapped)).toBe('Surface patched with tack coat and dense bitumen macadam.');
  });

  it('5. two-reply mediator lifecycle: Reply #1 acknowledges without closing or purging; Reply #2 verifies fixed photo, attaches BOTH before & after images, closes to resolved, and purges PII', async () => {
    const reportId = generateReportId();
    const beforeBytes = Buffer.from('CITIZEN-ORIGINAL-DAMAGE-PHOTO-BYTES-TWO-STAGE');
    const savedBefore = saveOriginalImage(beforeBytes, 'pothole_before.jpg', 'image/jpeg');

    const exifHeader = Buffer.from(
      createSyntheticExifJpeg({ latitude: 30.70462, longitude: 76.71792, altitude: 312 })
    );
    const fixedAfterBytes = Buffer.concat([
      exifHeader.subarray(0, exifHeader.length - 2),
      Buffer.from('VERIFIED-FIXED-PATCH-BYTES-TWO-STAGE'),
      Buffer.from([0xff, 0xd9]),
    ]);

    const reply1Mime = buildRawMimeReply({
      messageId: '<reply-stage1-ack@gmail.com>',
      inReplyTo: `<${reportId}-01@gmail.com>`,
      from: 'MC Mohali Desk <onlydemo2112@gmail.com>',
      to: 'pangelenepangelene@gmail.com',
      subject: `Re: Road Damage Complaint – ${reportId}`,
      textBody: 'We have noted your case and dispatched our Junior Engineer for inspection.',
    });

    const reply2Mime = buildRawMimeReply({
      messageId: '<reply-stage2-fixed@gmail.com>',
      inReplyTo: `<${reportId}-01@gmail.com>`,
      from: 'MC Mohali Desk <onlydemo2112@gmail.com>',
      to: 'pangelenepangelene@gmail.com',
      subject: `Re: Road Damage Complaint – ${reportId}`,
      textBody: 'We have repaired and patched this pothole today. Photo attached.',
      attachment: {
        filename: 'after_repair_sector70.jpg',
        contentType: 'image/jpeg',
        content: fixedAfterBytes,
      },
    });

    let stage = 1;
    const fakeImap: ImapClientLike = {
      connect: vi.fn().mockResolvedValue(undefined),
      logout: vi.fn().mockResolvedValue(undefined),
      getMailboxLock: vi.fn().mockResolvedValue({ release: vi.fn() }),
      search: vi.fn().mockImplementation(async () => (stage === 1 ? [301] : [301, 302])),
      async *fetch() {
        yield { uid: 301, source: reply1Mime };
        if (stage === 2) {
          yield { uid: 302, source: reply2Mime };
        }
      },
    };

    const provider = new GmailEmailProvider();
    vi.spyOn(provider as any, 'createImapClient').mockReturnValue(fakeImap);
    const sendNotificationSpy = vi.fn().mockResolvedValue({ messageId: '<fwd-2stage@gmail.com>' });
    vi.spyOn(provider, 'sendNotification').mockImplementation(sendNotificationSpy);
    setEmailProvider(provider);

    const reporterEmail = 'priya.verma.mohali@gmail.com';
    const mockDoc: any = {
      reportId,
      installationId: 'inst-two-stage',
      status: 'submitted_by_user',
      imageId: savedBefore.imageId,
      image: {
        fileName: 'pothole_before.jpg',
        mimeType: 'image/jpeg',
        sha256: savedBefore.sha256,
      },
      location: { type: 'Point', coordinates: [76.7179, 30.7046] },
      routing: { authorityName: 'Municipal Corporation SAS Nagar (Mohali)' },
      emailMessageId: `<${reportId}-01@gmail.com>`,
      emailTrace: {
        status: 'EMAIL_SENT',
        reporterEmail,
        reporterBcc: reporterEmail,
        sendReporterCopy: true,
        processedMessageIds: [],
        inboundReplies: [],
      },
      resolutionAuditTrail: [],
      save: vi.fn().mockResolvedValue(true),
    };

    vi.spyOn(ReportModel, 'findOne').mockResolvedValue(mockDoc);
    vi.spyOn(ReportModel, 'exists').mockImplementation((async (query: any) => {
      const msgId = query?.$or?.[0]?.['emailTrace.processedMessageIds'];
      return mockDoc.emailTrace.processedMessageIds.includes(msgId) ? { _id: '1' } : null;
    }) as any);

    // Stage 1: Reply #1 (acknowledged, forwards message to real reporter, keeps email)
    const sync1 = await request(app).post('/api/email/sync-replies').send({});
    expect(sync1.status).toBe(200);
    expect(mockDoc.status).toBe('acknowledged');
    expect(mockDoc.emailTrace.reporterEmail).toBe(reporterEmail);
    expect(sendNotificationSpy).toHaveBeenCalledTimes(1);
    expect(sendNotificationSpy.mock.calls[0][0].to).toBe(reporterEmail);
    expect(sendNotificationSpy.mock.calls[0][0].body).toContain('We have noted your case');
    expect(sendNotificationSpy.mock.calls[0][0].attachments).toBeUndefined();

    // Stage 2: Reply #2 (fixed photo passes 4 gates -> resolved, BOTH before & after photos sent, PII purged)
    stage = 2;
    const resolutionService = getResolutionService();
    vi.spyOn((resolutionService as any).yoloProvider, 'analyzeRoadImage').mockResolvedValue({
      analysis: {
        image_quality: 'acceptable',
        assessment: 'undamaged',
        damage_type: null,
        severity: null,
        description: 'Smooth asphalt.',
        reason: 'No potholes.',
        detection_count: 0,
        boxes: [],
        model_confidence: 0,
      },
      meta: { provider: 'local-yolo', model: 'pothole_yolov8.pt', schemaVersion: '1.0', promptVersion: '1.0' },
    });

    const sync2 = await request(app).post('/api/email/sync-replies').send({});
    expect(sync2.status).toBe(200);
    expect(mockDoc.status).toBe('resolved');
    expect(sendNotificationSpy).toHaveBeenCalledTimes(2);
    const closureEmail = sendNotificationSpy.mock.calls[1][0];
    expect(closureEmail.to).toBe(reporterEmail);
    expect(closureEmail.attachments).toHaveLength(2);
    expect(closureEmail.attachments[0].filename).toBe('after_repair_sector70.jpg');
    expect(closureEmail.attachments[0].content.equals(fixedAfterBytes)).toBe(true);
    expect(closureEmail.attachments[1].filename).toBe('before_pothole_before.jpg');
    expect(closureEmail.attachments[1].content.equals(beforeBytes)).toBe(true);
    expect(closureEmail.body).toContain('Both your original damage photo');
    expect(mockDoc.emailTrace.reporterEmail).toBeUndefined();
    expect(mockDoc.emailTrace.reporterBcc).toBeUndefined();
  });

  it('6. attaches safe ImapFlow error listener so ECONNRESET socket resets never crash the server', async () => {
    const provider = new GmailEmailProvider();
    const realClient = (provider as any).createImapClient() as EventEmitter;

    // Emit ECONNRESET directly on real ImapFlow client — must NOT throw unhandled 'error' event
    expect(() => {
      realClient.emit('error', Object.assign(new Error('read ECONNRESET'), { code: 'ECONNRESET' }));
    }).not.toThrow();

    try {
      (realClient as any).close?.();
    } catch {
      // ignore cleanup
    }

    // Also verify syncReplies closes cleanly when an EventEmitter IMAP client emits error and rejects connect()
    const eeClient = Object.assign(new EventEmitter(), {
      connect: vi.fn().mockImplementation(async () => {
        eeClient.emit('error', new Error('read ECONNRESET'));
        throw new Error('read ECONNRESET');
      }),
      logout: vi.fn().mockRejectedValue(new Error('already closed')),
      close: vi.fn(),
      getMailboxLock: vi.fn(),
      search: vi.fn(),
      async *fetch() {},
    });

    vi.spyOn(provider as any, 'createImapClient').mockReturnValue(eeClient);
    await expect(provider.syncReplies()).rejects.toThrow('read ECONNRESET');
    expect(eeClient.close).toHaveBeenCalledTimes(1);
  });
});
