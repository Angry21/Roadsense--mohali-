/**
 * Email Provider Abstraction (Phase 10: Email-Based Submission & Traceability).
 *
 * Implements:
 * - Common interface for outbound grievance complaints and inbound authority reply tracking.
 * - Enforces server-only credential handling (zero leak to client).
 * - Full RFC-2822 threading via messageId, threadId, In-Reply-To, and canonical RoadSense Report IDs.
 */

export interface EmailAttachment {
  filename: string;
  content: Buffer;
  contentType: string;
}

export interface SendComplaintOptions {
  reportId: string;
  recipient: string;
  reporterEmail?: string;
  sendReporterCopy: boolean;
  subject: string;
  body: string;
  attachment?: EmailAttachment;
}

export interface SendComplaintResult {
  messageId: string;
  threadId: string;
  recipient: string;
  cc?: string;
  bcc?: string;
  sentAt: string; // ISO-8601
  provider: string;
}

export interface IncomingEmailMessage {
  messageId: string;
  threadId: string;
  from: string;
  to: string;
  subject: string;
  body: string;
  receivedAt: string; // ISO-8601
  inReplyTo?: string;
  references?: string[];
  attachments?: EmailAttachment[];
}

export interface MatchedReply {
  reportId: string;
  messageId: string;
  threadId: string;
  sender: string;
  subject: string;
  body: string;
  receivedAt: string; // ISO-8601
  attachments?: EmailAttachment[];
}

export interface SyncRepliesResult {
  matchedReplies: MatchedReply[];
  unmatchedEmails: IncomingEmailMessage[];
}

export interface SendNotificationOptions {
  to: string;
  subject: string;
  body: string;
  attachments?: EmailAttachment[];
}

export interface EmailProvider {
  readonly name: string;
  sendComplaint(options: SendComplaintOptions): Promise<SendComplaintResult>;
  sendNotification(options: SendNotificationOptions): Promise<{ messageId: string }>;
  getMessage(messageId: string): Promise<IncomingEmailMessage | null>;
  getThread(threadId: string): Promise<IncomingEmailMessage[]>;
  syncReplies(): Promise<SyncRepliesResult>;
}
