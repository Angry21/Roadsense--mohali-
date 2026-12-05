/**
 * Gmail Email Provider (Outbound SMTP + Real IMAP Inbound Reply & Attachment Sync).
 *
 * Implements:
 * - Outbound grievance delivery via Nodemailer + Gmail SMTP with private BCC copy.
 * - Real inbound IMAP polling (`imap.gmail.com:993`, TLS) via `imapflow` + `mailparser`.
 * - Multi-rule matching to canonical Report IDs (`X-RoadSense-Report-Id`, Subject, In-Reply-To,
 *   References, and email body) with quoted-reply stripping.
 * - Extracts JPEG/PNG/WebP attachments up to 15 MB for 4-gate accountable closure.
 * - Credentials (`GMAIL_USER`, `GMAIL_APP_PASSWORD`) strictly server-side only.
 */

import path from 'path';
import crypto from 'crypto';
import nodemailer from 'nodemailer';
import type { Transporter, SendMailOptions } from 'nodemailer';
import { ImapFlow } from 'imapflow';
import { simpleParser, type ParsedMail, type AddressObject } from 'mailparser';
import { config } from '../../config/index.js';
import { isDBConnected } from '../../db/connection.js';
import { ReportModel } from '../../models/Report.js';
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

const SUPPORTED_ATTACHMENT_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_ATTACHMENT_BYTES = 15 * 1024 * 1024;
const IMAP_LOOKBACK_DAYS = 14;
const IMAP_MAX_MESSAGES_PER_SYNC = 40;

export interface ParsedInboundEmail extends IncomingEmailMessage {
  rawText: string;
  senderAddress?: string;
}

export interface ImapClientLike {
  connect(): Promise<void>;
  logout(): Promise<void>;
  close?(): void;
  on?(event: string, listener: (err: Error) => void): unknown;
  getMailboxLock(mailbox: string): Promise<{ release(): void }>;
  search(criteria: Record<string, unknown>, options?: Record<string, unknown>): Promise<number[] | false>;
  fetch(
    range: string | number[],
    query: Record<string, unknown>,
    options?: Record<string, unknown>
  ): AsyncIterable<{ uid: number; source?: Buffer }>;
  messageFlagsAdd?(
    range: string | number[] | { uid: number },
    flags: string[],
    options?: Record<string, unknown>
  ): Promise<boolean>;
}

/**
 * Extract the new reply portion of an email body, stripping quoted original messages
 * (Gmail `On ... wrote:`, Outlook `From:/Sent:`, `Original Message` blocks, and `>` lines).
 */
export function stripQuotedReplyText(rawText: string): string {
  if (!rawText || typeof rawText !== 'string') return '';
  const normalized = rawText.replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');
  const kept: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    // Gmail single-line attribution: "On Fri, Dec 4, 2026 at 10:15 PM ... wrote:"
    if (/^On\s+.+\bwrote:\s*$/i.test(trimmed)) {
      break;
    }

    // Gmail wrapped 2-line attribution ("On ... <email>" followed by "wrote:")
    if (
      /^On\s+(Mon|Tue|Wed|Thu|Fri|Sat|Sun|\w{3,9}\s+\d{1,2}|\d{1,2}\s+\w{3,9})/i.test(trimmed) &&
      i + 1 < lines.length &&
      /\bwrote:\s*$/i.test(lines[i + 1].trim())
    ) {
      break;
    }

    // Outlook / standard reply dividers
    if (/^-{2,}\s*(Original Message|Forwarded message)\s*-{2,}/i.test(trimmed)) {
      break;
    }

    if (/^From:\s+.+@.+/i.test(trimmed)) {
      const nextFew = lines.slice(i + 1, i + 4).join('\n');
      if (/\b(Sent|Date|Subject):/i.test(nextFew)) {
        break;
      }
    }

    if (trimmed.startsWith('>')) {
      continue;
    }

    kept.push(line);
  }

  const stripped = kept.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  if (stripped.length > 0) {
    return stripped;
  }

  // Fallback: non-quoted lines if attribution broke everything cleanly
  const nonQuoted = lines
    .filter((l) => !l.trim().startsWith('>'))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return nonQuoted || normalized.trim();
}

/**
 * Extract canonical RoadSense Report ID (`RS-MHL-...`) from a text snippet or message header.
 */
export function extractReportIdFromText(text: string): string | null {
  if (!text) return null;

  // Prefer canonical timestamped report IDs (`RS-MHL-YYYYMMDD-XXXXXX`) so wrapped
  // outbound Message-IDs like `<RS-MHL-RS-MHL-20261204-ABCDEF-hex@gmail.com>` extract cleanly.
  const canonicalMatch = text.match(/\b(RS-MHL-\d{8}-[A-Za-z0-9]{4,12})\b/i);
  if (canonicalMatch) {
    return canonicalMatch[1].toUpperCase();
  }

  const genericMatch = text.match(/\b(RS-MHL-[A-Za-z0-9-]+)\b/i);
  if (genericMatch) {
    return genericMatch[1].toUpperCase();
  }

  return null;
}

function normalizeMimeType(rawMime: string | undefined, filename: string | undefined): string | null {
  const lowerMime = (rawMime || '').toLowerCase().split(';')[0].trim();
  if (SUPPORTED_ATTACHMENT_MIMES.has(lowerMime)) {
    return lowerMime;
  }
  const ext = path.extname(filename || '').toLowerCase();
  if (lowerMime === 'application/octet-stream' || lowerMime.startsWith('image/') || !lowerMime) {
    if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
    if (ext === '.png') return 'image/png';
    if (ext === '.webp') return 'image/webp';
  }
  return null;
}

function extractAddressText(addr: AddressObject | AddressObject[] | undefined): {
  display: string;
  address?: string;
} {
  if (!addr) return { display: '' };
  const first = Array.isArray(addr) ? addr[0] : addr;
  return {
    display: first?.text || first?.value?.[0]?.address || '',
    address: first?.value?.[0]?.address?.toLowerCase(),
  };
}

/**
 * Parse a raw RFC-2822 MIME buffer using `mailparser` and extract clean reply body + image attachments.
 */
export async function parseInboundMimeMessage(rawSource: Buffer): Promise<ParsedInboundEmail> {
  const parsed: ParsedMail = await simpleParser(rawSource);

  const fromInfo = extractAddressText(parsed.from);
  const toInfo = extractAddressText(parsed.to);

  const rawText =
    parsed.text?.trim() ||
    (typeof parsed.html === 'string'
      ? parsed.html
          .replace(/<br\s*\/?>/gi, '\n')
          .replace(/<\/p>/gi, '\n')
          .replace(/<[^>]+>/g, '')
          .trim()
      : '');

  const replyBody = stripQuotedReplyText(rawText);

  const referencesList = Array.isArray(parsed.references)
    ? parsed.references.map(String)
    : typeof parsed.references === 'string'
      ? parsed.references.split(/\s+/).filter(Boolean)
      : undefined;

  const messageId =
    parsed.messageId ||
    `<IMAP-${crypto.createHash('sha256').update(rawSource).digest('hex').slice(0, 16)}@imap.gmail.com>`;

  const attachments: EmailAttachment[] = [];
  for (const att of parsed.attachments || []) {
    if (!Buffer.isBuffer(att.content)) continue;
    if (att.content.length < 16 || att.content.length > MAX_ATTACHMENT_BYTES) continue;

    const normalizedMime = normalizeMimeType(att.contentType, att.filename);
    if (!normalizedMime) continue;

    attachments.push({
      filename:
        att.filename ||
        `authority_reply.${normalizedMime === 'image/png' ? 'png' : normalizedMime === 'image/webp' ? 'webp' : 'jpg'}`,
      content: att.content,
      contentType: normalizedMime,
    });
  }

  return {
    messageId,
    threadId: parsed.inReplyTo || messageId,
    from: fromInfo.display || fromInfo.address || 'unknown@unknown',
    senderAddress: fromInfo.address,
    to: toInfo.display || toInfo.address || '',
    subject: parsed.subject || '(No Subject)',
    body: replyBody || rawText,
    rawText,
    receivedAt: (parsed.date || new Date()).toISOString(),
    inReplyTo: parsed.inReplyTo || undefined,
    references: referencesList,
    attachments: attachments.length > 0 ? attachments : undefined,
  };
}

export function extractReportIdFromParsedMail(parsed: ParsedInboundEmail, rawHeaderReportId?: string): string | null {
  const candidates = [
    rawHeaderReportId || '',
    parsed.subject || '',
    parsed.inReplyTo || '',
    ...(parsed.references || []),
    parsed.body || '',
    parsed.rawText || '',
  ];

  for (const candidate of candidates) {
    const found = extractReportIdFromText(candidate);
    if (found) return found;
  }

  return null;
}

export class GmailEmailProvider implements EmailProvider {
  public readonly name = 'gmail-provider';

  private transporter: Transporter | null = null;

  constructor() {
    if (config.gmailUser && config.gmailAppPassword) {
      this.transporter = nodemailer.createTransport({
        service: 'gmail',
        auth: {
          user: config.gmailUser,
          pass: config.gmailAppPassword.replace(/\s+/g, ''),
        },
      });
    }
  }

  protected createImapClient(): ImapClientLike {
    const client = new ImapFlow({
      host: 'imap.gmail.com',
      port: 993,
      secure: true,
      connectionTimeout: 15_000,
      greetingTimeout: 15_000,
      socketTimeout: 30_000,
      auth: {
        user: config.gmailUser,
        pass: config.gmailAppPassword.replace(/\s+/g, ''),
      },
      logger: false,
    });
    client.on('error', (err: Error) => {
      console.warn('[RoadSense IMAP] Transient ImapFlow socket error:', err?.message || err);
    });
    return client as unknown as ImapClientLike;
  }

  async sendComplaint(options: SendComplaintOptions): Promise<SendComplaintResult> {
    if (!this.transporter) {
      throw new Error(
        'Gmail credentials are not configured on the server. Set GMAIL_USER and GMAIL_APP_PASSWORD in server/.env.'
      );
    }

    const uniqueMsgId = `<${options.reportId}-${crypto.randomBytes(4).toString('hex')}@gmail.com>`;
    const threadId = `RS-THREAD-${options.reportId}`;
    const sentAt = new Date().toISOString();

    const mailOptions: SendMailOptions = {
      from: `"${config.senderName}" <${config.gmailUser}>`,
      to: options.recipient,
      subject: options.subject,
      text: options.body,
      messageId: uniqueMsgId,
      headers: {
        'X-RoadSense-Report-Id': options.reportId,
        'X-RoadSense-Thread-Id': threadId,
      },
    };

    // Citizen Privacy Safeguard: Reporter copy is sent via BCC so the authority cannot see the resident's email
    if (options.sendReporterCopy && options.reporterEmail) {
      mailOptions.bcc = options.reporterEmail;
    }

    // Attach original road image evidence
    if (options.attachment) {
      mailOptions.attachments = [
        {
          filename: options.attachment.filename,
          content: options.attachment.content,
          contentType: options.attachment.contentType,
        },
      ];
    }

    try {
      const info = await this.transporter.sendMail(mailOptions);

      return {
        messageId: info.messageId || uniqueMsgId,
        threadId,
        recipient: options.recipient,
        cc: typeof mailOptions.cc === 'string' ? mailOptions.cc : undefined,
        bcc: typeof mailOptions.bcc === 'string' ? mailOptions.bcc : undefined,
        sentAt,
        provider: this.name,
      };
    } catch (err) {
      const errMsg = (err as Error)?.message || '';
      if (errMsg.includes('535') || errMsg.includes('BadCredentials')) {
        throw new Error(
          `Gmail SMTP Authentication failed. Google requires a 16-character App Password (generated at https://myaccount.google.com/apppasswords) rather than a regular account password. Details: ${errMsg}`
        );
      }
      throw err;
    }
  }

  async sendNotification(options: SendNotificationOptions): Promise<{ messageId: string }> {
    if (!this.transporter) {
      throw new Error(
        'Gmail credentials are not configured on the server. Set GMAIL_USER and GMAIL_APP_PASSWORD in server/.env.'
      );
    }
    try {
      const info = await this.transporter.sendMail({
        from: `"${config.senderName}" <${config.gmailUser}>`,
        to: options.to,
        subject: options.subject,
        text: options.body,
        attachments: options.attachments?.map((att) => ({
          filename: att.filename,
          content: att.content,
          contentType: att.contentType,
        })),
      });
      return { messageId: info.messageId || '' };
    } catch (err) {
      const errMsg = (err as Error)?.message || '';
      if (errMsg.includes('535') || errMsg.includes('BadCredentials')) {
        throw new Error(
          `Gmail SMTP Authentication failed for notification. Google requires a 16-character App Password (https://myaccount.google.com/apppasswords). Details: ${errMsg}`
        );
      }
      throw err;
    }
  }

  async getMessage(_messageId: string): Promise<IncomingEmailMessage | null> {
    return null;
  }

  async getThread(_threadId: string): Promise<IncomingEmailMessage[]> {
    return [];
  }

  /**
   * Poll Gmail INBOX via IMAP (imap.gmail.com:993, TLS) for authority replies & image attachments.
   */
  async syncReplies(): Promise<SyncRepliesResult> {
    if (!config.gmailUser || !config.gmailAppPassword) {
      return {
        matchedReplies: [],
        unmatchedEmails: [],
      };
    }

    const client = this.createImapClient();
    if (typeof client.on === 'function') {
      client.on('error', (err: Error) => {
        console.warn('[RoadSense IMAP] Transient socket error during sync:', err?.message || err);
      });
    }
    const matchedReplies: MatchedReply[] = [];
    const unmatchedEmails: IncomingEmailMessage[] = [];

    let lock: { release(): void } | null = null;
    try {
      await client.connect();
      lock = await client.getMailboxLock('INBOX');

      const sinceDate = new Date(Date.now() - IMAP_LOOKBACK_DAYS * 24 * 60 * 60 * 1000);
      const searchResult = await client.search({ since: sinceDate }, { uid: true });
      const allUids = Array.isArray(searchResult) ? searchResult : [];
      if (allUids.length === 0) {
        return { matchedReplies, unmatchedEmails };
      }

      const recentUids = allUids.slice(-IMAP_MAX_MESSAGES_PER_SYNC);
      const ownAddress = config.gmailUser.toLowerCase();

      // Drain the IMAP fetch stream completely before issuing any flag/DB calls to avoid ImapFlow deadlocks
      const rawMessages: Array<{ uid: number; source: Buffer }> = [];
      for await (const msg of client.fetch(recentUids, { uid: true, source: true }, { uid: true })) {
        if (msg.source && Buffer.isBuffer(msg.source)) {
          rawMessages.push({ uid: msg.uid, source: msg.source });
        }
      }

      const uidsToMarkSeen: number[] = [];

      for (const msg of rawMessages) {
        const parsed = await parseInboundMimeMessage(msg.source);

        // Ignore RoadSense's own outbound citizen notification emails if they appear in INBOX
        if (parsed.subject.startsWith('Official Government Response – RoadSense Update')) {
          continue;
        }
        // Ignore RoadSense's own initial complaint emails if sent to itself without reply headers
        if (
          parsed.senderAddress === ownAddress &&
          !parsed.inReplyTo &&
          !parsed.subject.toLowerCase().startsWith('re:')
        ) {
          continue;
        }

        let reportId = extractReportIdFromParsedMail(parsed);

        // Database fallback match via In-Reply-To / References messageId when Report ID absent in headers/body
        if (!reportId && isDBConnected() && (parsed.inReplyTo || parsed.references?.length)) {
          const refIds = [parsed.inReplyTo, ...(parsed.references || [])].filter(
            (id): id is string => Boolean(id)
          );
          if (refIds.length > 0) {
            try {
              const linked = await ReportModel.findOne({
                $or: [
                  { emailMessageId: { $in: refIds } },
                  { 'emailTrace.emailMessageId': { $in: refIds } },
                ],
              })
                .select('reportId')
                .lean();
              if (linked?.reportId) {
                reportId = linked.reportId;
              }
            } catch {
              // ignore DB fallback lookup errors during IMAP scan
            }
          }
        }

        if (reportId) {
          // Deduplicate against already-processed IMAP Message-IDs in MongoDB
          if (isDBConnected()) {
            try {
              const alreadyStored = await ReportModel.exists({
                reportId,
                $or: [
                  { 'emailTrace.processedMessageIds': parsed.messageId },
                  { 'emailTrace.authorityResponse.messageId': parsed.messageId },
                ],
              });
              if (alreadyStored) {
                continue;
              }
            } catch {
              // route handler also enforces processedMessageIds idempotency
            }
          }

          matchedReplies.push({
            reportId,
            messageId: parsed.messageId,
            threadId: `RS-THREAD-${reportId}`,
            sender: parsed.from,
            subject: parsed.subject,
            body: parsed.body,
            receivedAt: parsed.receivedAt,
            attachments: parsed.attachments,
          });
          uidsToMarkSeen.push(msg.uid);
        } else {
          unmatchedEmails.push({
            messageId: parsed.messageId,
            threadId: parsed.threadId,
            from: parsed.from,
            to: parsed.to,
            subject: parsed.subject,
            body: parsed.body,
            receivedAt: parsed.receivedAt,
            inReplyTo: parsed.inReplyTo,
            references: parsed.references,
            attachments: parsed.attachments,
          });
        }
      }

      if (uidsToMarkSeen.length > 0 && typeof client.messageFlagsAdd === 'function') {
        try {
          await client.messageFlagsAdd(uidsToMarkSeen, ['\\Seen'], { uid: true });
        } catch {
          // non-fatal if mailbox flag update fails
        }
      }

      return { matchedReplies, unmatchedEmails };
    } finally {
      if (lock) {
        try {
          lock.release();
        } catch {
          // ignore lock release error
        }
      }
      try {
        await client.logout();
      } catch {
        try {
          client.close?.();
        } catch {
          // ignore close error if socket already reset
        }
      }
    }
  }
}
