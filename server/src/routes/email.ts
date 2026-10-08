/**
 * Email Submission & Response Tracking Router (Phases 10–16).
 *
 * Implements:
 * - Real email-based complaint submission with original image attachment (Phase 10 & 12).
 * - Clear distinction between Demo Authority and Official Authority (Phase 11).
 * - Citizen copy with explicit consent checkbox (Phase 13).
 * - Database email delivery traceability (Phase 14).
 * - Multi-rule Authority Reply matching (threadId, In-Reply-To, Report ID) (Phase 15).
 * - Unmatched reply safety: Never attach unmatched replies to arbitrary reports (Phase 15).
 */

import { Router, Request, Response, NextFunction } from 'express';
import { ReportModel } from '../models/Report.js';
import { createAppError } from '../middleware/errorHandler.js';
import { getImageBuffer } from '../services/imageStorage.js';
import {
  getEmailProvider,
  getDemoEmailProvider,
  getAuthorityRecipient,
} from '../services/email/index.js';

const router = Router();

/**
 * GET /api/email/authority-recipient
 * Retrieve active authority inbox details and mode (demo vs official).
 */
router.get('/authority-recipient', (_req: Request, res: Response) => {
  const recipientInfo = getAuthorityRecipient();
  res.status(200).json({
    ok: true,
    recipient: recipientInfo,
  });
});

/**
 * POST /api/reports/:id/submit-email
 * Send complaint email via configured EmailProvider (Gmail or Demo).
 */
router.post('/:id/submit-email', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const reportId = req.params['id'];
    const { reporterEmail, sendReporterCopy = false, subject, body } = req.body || {};

    // 1. Fetch report from database
    const doc = await ReportModel.findOne({ reportId });
    if (!doc) {
      return next(createAppError('Report not found.', 404, 'REPORT_NOT_FOUND'));
    }

    // Phase 13: Reporter copy requires explicit consent and valid format
    if (sendReporterCopy) {
      if (!reporterEmail || typeof reporterEmail !== 'string' || !reporterEmail.includes('@')) {
        return next(
          createAppError('A valid reporter email is required to send a copy.', 400, 'BAD_REQUEST')
        );
      }
    }

    // Determine authority recipient
    const authorityInfo = getAuthorityRecipient();
    const recipient = authorityInfo.email;

    // Load original image buffer if stored
    let imageAttachment = undefined;
    if (doc.imageId) {
      const buffer = getImageBuffer(doc.imageId);
      if (buffer) {
        imageAttachment = {
          filename: doc.image.fileName || `${doc.reportId}.jpg`,
          content: buffer,
          contentType: doc.image.mimeType || 'image/jpeg',
        };
      }
    }

    // Build subject and body (Phase 9 & 12)
    const emailSubject = subject?.trim() || `Road Damage Complaint – ${doc.reportId}`;
    const emailBody = body?.trim() || doc.complaint?.body || 'Civic road damage report.';

    // Attempt sending via EmailProvider
    const emailProvider = getEmailProvider();
    let sendResult;

    try {
      sendResult = await emailProvider.sendComplaint({
        reportId: doc.reportId,
        recipient,
        reporterEmail: sendReporterCopy ? reporterEmail : undefined,
        sendReporterCopy: Boolean(sendReporterCopy),
        subject: emailSubject,
        body: emailBody,
        attachment: imageAttachment,
      });
    } catch (sendErr) {
      console.error('[RoadSense Email] Delivery failed:', (sendErr as Error)?.message);
      // Phase 14 & 22: Email failure must NOT mark report as sent
      doc.emailTrace = {
        recipient,
        reporterEmail: sendReporterCopy ? reporterEmail : undefined,
        sendReporterCopy: Boolean(sendReporterCopy),
        status: 'EMAIL_FAILED',
        provider: emailProvider.name,
      };
      await doc.save();

      return next(
        createAppError(
          `Failed to deliver email: ${(sendErr as Error)?.message || 'Email delivery failed'}`,
          502,
          'EMAIL_DELIVERY_FAILED'
        )
      );
    }

    // Update document with successful email submission and trace metadata (Phase 14)
    doc.status = 'submitted_by_user';
    doc.emailMessageId = sendResult.messageId;
    doc.emailThreadId = sendResult.threadId;

    doc.submission = {
      channelType: 'email',
      submittedAt: new Date(),
      submissionMethod: 'email',
      submissionConfirmedByUser: true,
      referenceId: sendResult.threadId,
      referenceRecordedAt: new Date(),
    };

    doc.emailTrace = {
      emailMessageId: sendResult.messageId,
      emailThreadId: sendResult.threadId,
      recipient: sendResult.recipient,
      reporterEmail: sendReporterCopy ? reporterEmail : undefined,
      sendReporterCopy: Boolean(sendReporterCopy),
      sentAt: new Date(sendResult.sentAt),
      provider: sendResult.provider,
      status: 'EMAIL_SENT',
    };

    await doc.save();

    res.status(200).json({
      ok: true,
      reportId: doc.reportId,
      emailMessageId: sendResult.messageId,
      emailThreadId: sendResult.threadId,
      status: 'EMAIL_SENT',
      recipient: sendResult.recipient,
      cc: sendResult.cc,
      sentAt: sendResult.sentAt,
      authorityMode: authorityInfo.mode,
      isOfficial: authorityInfo.isOfficial,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/reports/:id/email-status
 * Check delivery status and any matched authority response for a report.
 */
router.get('/:id/email-status', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const reportId = req.params['id'];
    const doc = await ReportModel.findOne({ reportId });
    if (!doc) {
      return next(createAppError('Report not found.', 404, 'REPORT_NOT_FOUND'));
    }

    res.status(200).json({
      ok: true,
      reportId: doc.reportId,
      status: doc.status,
      emailTrace: doc.emailTrace || null,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/email/sync-replies
 * Synchronize and match incoming replies against sent reports (Phase 15).
 */
router.post('/sync-replies', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const emailProvider = getEmailProvider();
    const syncResult = await emailProvider.syncReplies();

    const updatedReports: string[] = [];

    // For every confidently matched reply, update the corresponding report
    for (const match of syncResult.matchedReplies) {
      const doc = await ReportModel.findOne({ reportId: match.reportId });
      if (doc) {
        if (!doc.emailTrace) {
          doc.emailTrace = {
            status: 'AUTHORITY_RESPONSE_RECEIVED',
            provider: emailProvider.name,
          };
        }
        doc.emailTrace.status = 'AUTHORITY_RESPONSE_RECEIVED';
        doc.emailTrace.authorityResponse = {
          sender: match.sender,
          subject: match.subject,
          body: match.body,
          receivedAt: new Date(match.receivedAt),
          messageId: match.messageId,
        };
        await doc.save();
        updatedReports.push(doc.reportId);

        // Section 16: Forward response to citizen via RoadSense sending account
        if (doc.emailTrace.reporterEmail && doc.emailTrace.sendReporterCopy) {
          try {
            await emailProvider.sendNotification({
              to: doc.emailTrace.reporterEmail,
              subject: `RoadSense Update – ${doc.reportId}`,
              body: `Hello,\n\nThere is an update regarding your RoadSense report.\n\nReport ID:\n${doc.reportId}\n\nResponse received from the reporting channel:\n\n"${match.body}"\n\nThis response is being forwarded to you by RoadSense.\n\nRegards,\nRoadSense\nMohali Road Reporting`,
            });
          } catch (forwardErr) {
            console.warn('[RoadSense] Failed to forward authority reply to citizen:', forwardErr);
          }
        }
      }
    }

    res.status(200).json({
      ok: true,
      matchedCount: syncResult.matchedReplies.length,
      unmatchedCount: syncResult.unmatchedEmails.length,
      updatedReports,
      unmatchedEmails: syncResult.unmatchedEmails,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/email/simulate-reply
 * Demo helper to simulate an incoming authority reply for a specific report (Phase 15, 16 & 20).
 * Clearly marked as Demo Authority Response.
 */
router.post('/simulate-reply', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { reportId, body, subject, from = 'Demo Authority Inbox <onlydemo2112@gmail.com>' } = req.body || {};

    if (!reportId) {
      return next(createAppError('reportId is required to simulate a reply.', 400, 'BAD_REQUEST'));
    }

    const doc = await ReportModel.findOne({ reportId });
    if (!doc) {
      return next(createAppError('Report not found.', 404, 'REPORT_NOT_FOUND'));
    }

    const demoProvider = getDemoEmailProvider();
    const replySubject = subject || `Re: Road Damage Complaint – ${doc.reportId}`;
    const replyBody =
      body ||
      'Your complaint has been received for demonstration purposes. The reported road location has been noted for review.';

    // Enqueue reply in demo mailbox
    demoProvider.enqueueIncomingReply({
      from,
      to: 'onlydemo2112@gmail.com',
      subject: replySubject,
      body: replyBody,
      threadId: doc.emailThreadId,
      inReplyTo: doc.emailMessageId,
    });

    // Run synchronization
    const syncResult = await demoProvider.syncReplies();
    let forwardedToCitizen = false;

    for (const match of syncResult.matchedReplies) {
      if (match.reportId === doc.reportId) {
        doc.emailTrace = {
          ...(doc.emailTrace || { status: 'AUTHORITY_RESPONSE_RECEIVED' }),
          status: 'AUTHORITY_RESPONSE_RECEIVED',
          authorityResponse: {
            sender: match.sender,
            subject: match.subject,
            body: match.body,
            receivedAt: new Date(match.receivedAt),
            messageId: match.messageId,
          },
        };
        await doc.save();

        // Section 16: Forward demo response to reporter via RoadSense sending account
        if (doc.emailTrace.reporterEmail && doc.emailTrace.sendReporterCopy) {
          try {
            await demoProvider.sendNotification({
              to: doc.emailTrace.reporterEmail,
              subject: `RoadSense Update – ${doc.reportId}`,
              body: `Hello,\n\nThere is an update regarding your RoadSense report.\n\nReport ID:\n${doc.reportId}\n\nResponse received from the reporting channel:\n\n"${match.body}"\n\nThis response is being forwarded to you by RoadSense.\n\nRegards,\nRoadSense\nMohali Road Reporting`,
            });
            forwardedToCitizen = true;
          } catch (forwardErr) {
            console.warn('[RoadSense] Failed to forward demo reply to citizen:', forwardErr);
          }
        }
      }
    }

    res.status(200).json({
      ok: true,
      reportId: doc.reportId,
      authorityResponse: doc.emailTrace?.authorityResponse,
      forwardedToCitizen,
      status: doc.emailTrace?.status,
    });
  } catch (err) {
    next(err);
  }
});

export { router as emailRouter };
