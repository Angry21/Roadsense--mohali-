/**
 * Demo Email Provider (Phase 11 & 20: Controlled Demonstration and Testing).
 *
 * Implements:
 * - Deterministic, reliable email transmission for testing and presentations.
 * - Tracks sent complaints with unique messageId, threadId, and recipient metadata.
 * - Allows simulating authority responses to verify reply tracking (Phase 15).
 * - Matches incoming replies by:
 *     1. threadId
 *     2. In-Reply-To / References headers
 *     3. RoadSense Report ID in subject/body
 * - Strictly labels non-matching incoming emails as UNMATCHED_EMAIL (never guesses).
 */

import crypto from 'crypto';
import { config } from '../../config/index.js';
import type {
  EmailProvider,
  EmailAttachment,
  SendComplaintOptions,
  SendComplaintResult,
  SendNotificationOptions,
  IncomingEmailMessage,
  SyncRepliesResult,
  MatchedReply,
} from './EmailProvider.js';

interface StoredSentEmail {
  options: SendComplaintOptions;
  result: SendComplaintResult;
}

export class DemoEmailProvider implements EmailProvider {
  public readonly name = 'demo-email-provider';

  private sentEmails = new Map<string, StoredSentEmail>();
  private incomingQueue: IncomingEmailMessage[] = [];
  private processedReplies: MatchedReply[] = [];
  private unmatchedEmails: IncomingEmailMessage[] = [];

  async sendComplaint(options: SendComplaintOptions): Promise<SendComplaintResult> {
    const threadPart = crypto.randomBytes(4).toString('hex');
    const msgPart = crypto.randomBytes(6).toString('hex');
    const messageId = `<RS-MSG-${options.reportId}-${msgPart}@demo.roadsense.mohali>`;
    const threadId = `RS-THREAD-${threadPart}`;
    const sentAt = new Date().toISOString();

    const result: SendComplaintResult = {
      messageId,
      threadId,
      recipient: options.recipient,
      cc: undefined,
      bcc: options.sendReporterCopy && options.reporterEmail ? options.reporterEmail : undefined,
      sentAt,
      provider: this.name,
    };

    this.sentEmails.set(messageId, { options, result });
    return result;
  }

  private notifications: Array<{
    from: string;
    to: string;
    subject: string;
    body: string;
    sentAt: string;
    messageId: string;
    attachments?: EmailAttachment[];
  }> = [];

  async sendNotification(options: SendNotificationOptions): Promise<{ messageId: string }> {
    const messageId = `<RS-UPDATE-${crypto.randomBytes(6).toString('hex')}@demo.roadsense.mohali>`;
    const from = `"${config.senderName}" <${config.gmailUser || 'pangelenepangelene@gmail.com'}>`;
    this.notifications.push({
      from,
      to: options.to,
      subject: options.subject,
      body: options.body,
      sentAt: new Date().toISOString(),
      messageId,
      attachments: options.attachments,
    });
    return { messageId };
  }

  public getNotifications() {
    return [...this.notifications];
  }

  async getMessage(messageId: string): Promise<IncomingEmailMessage | null> {
    const found = this.incomingQueue.find((m) => m.messageId === messageId);
    return found || null;
  }

  async getThread(threadId: string): Promise<IncomingEmailMessage[]> {
    return this.incomingQueue.filter((m) => m.threadId === threadId);
  }

  /**
   * Simulate receiving an incoming reply from an authority.
   */
  public enqueueIncomingReply(reply: {
    from: string;
    to: string;
    subject: string;
    body: string;
    threadId?: string;
    inReplyTo?: string;
    references?: string[];
    attachments?: EmailAttachment[];
  }): IncomingEmailMessage {
    const messageId = `<INCOMING-${crypto.randomBytes(6).toString('hex')}@authority.gov.in>`;
    const incoming: IncomingEmailMessage = {
      messageId,
      threadId: reply.threadId || `THREAD-${crypto.randomBytes(4).toString('hex')}`,
      from: reply.from,
      to: reply.to,
      subject: reply.subject,
      body: reply.body,
      receivedAt: new Date().toISOString(),
      inReplyTo: reply.inReplyTo,
      references: reply.references,
      attachments: reply.attachments,
    };

    this.incomingQueue.push(incoming);
    return incoming;
  }

  /**
   * Synchronize replies by matching against sent complaint records.
   * Matching rules (Phase 15):
   * 1. Exact threadId match against a sent complaint
   * 2. In-Reply-To / References header match against a sent complaint messageId
   * 3. RoadSense Report ID (RS-MHL-...) in subject or body
   */
  async syncReplies(): Promise<SyncRepliesResult> {
    const newMatched: MatchedReply[] = [];

    for (const incoming of this.incomingQueue) {
      let matchedReportId: string | null = null;

      // Rule 1: threadId match
      for (const sent of this.sentEmails.values()) {
        if (sent.result.threadId === incoming.threadId) {
          matchedReportId = sent.options.reportId;
          break;
        }
      }

      // Rule 2: In-Reply-To or References match
      if (!matchedReportId && (incoming.inReplyTo || incoming.references)) {
        for (const sent of this.sentEmails.values()) {
          if (
            incoming.inReplyTo === sent.result.messageId ||
            (incoming.references && incoming.references.includes(sent.result.messageId))
          ) {
            matchedReportId = sent.options.reportId;
            break;
          }
        }
      }

      // Rule 3: Canonical Report ID in subject or body
      if (!matchedReportId) {
        const reportIdRegex = /RS-MHL-[A-Za-z0-9-]+/i;
        const matchSubject = incoming.subject.match(reportIdRegex);
        const matchBody = incoming.body.match(reportIdRegex);
        const foundId = matchSubject ? matchSubject[0] : matchBody ? matchBody[0] : null;

        if (foundId) {
          let canonicalId = foundId.toUpperCase();
          for (const sent of this.sentEmails.values()) {
            if (sent.options.reportId.toUpperCase() === foundId.toUpperCase()) {
              canonicalId = sent.options.reportId;
              break;
            }
          }
          matchedReportId = canonicalId;
        }
      }

      if (matchedReportId) {
        const matched: MatchedReply = {
          reportId: matchedReportId,
          messageId: incoming.messageId,
          threadId: incoming.threadId,
          sender: incoming.from,
          subject: incoming.subject,
          body: incoming.body,
          receivedAt: incoming.receivedAt,
          attachments: incoming.attachments,
        };
        newMatched.push(matched);
        this.processedReplies.push(matched);
      } else {
        // Unmatched message (Phase 15: Never guess or attach to arbitrary report)
        this.unmatchedEmails.push(incoming);
      }
    }

    // Clear processed from active incoming queue
    this.incomingQueue = [];

    return {
      matchedReplies: newMatched,
      unmatchedEmails: [...this.unmatchedEmails],
    };
  }

  public getSentEmails(): StoredSentEmail[] {
    return Array.from(this.sentEmails.values());
  }

  public clear(): void {
    this.sentEmails.clear();
    this.incomingQueue = [];
    this.processedReplies = [];
    this.unmatchedEmails = [];
    this.notifications = [];
  }
}
