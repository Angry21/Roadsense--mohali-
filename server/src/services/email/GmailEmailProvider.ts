/**
 * Gmail Email Provider (Phase 10: Real Gmail Outbound Grievance Delivery).
 *
 * Implements:
 * - Real Gmail transmission using Nodemailer with Gmail SMTP.
 * - Credentials (`GMAIL_USER`, `GMAIL_APP_PASSWORD`) are strictly server-side only.
 * - Sends structured complaint with Report ID in subject and attaches original image.
 * - Adds citizen CC only if explicit consent was granted.
 */

import nodemailer from 'nodemailer';
import type { Transporter, SendMailOptions } from 'nodemailer';
import crypto from 'crypto';
import { config } from '../../config/index.js';
import type {
  EmailProvider,
  SendComplaintOptions,
  SendComplaintResult,
  SendNotificationOptions,
  IncomingEmailMessage,
  SyncRepliesResult,
} from './EmailProvider.js';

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

  async sendComplaint(options: SendComplaintOptions): Promise<SendComplaintResult> {
    if (!this.transporter) {
      throw new Error(
        'Gmail credentials are not configured on the server. Set GMAIL_USER and GMAIL_APP_PASSWORD in server/.env.'
      );
    }

    const uniqueMsgId = `<RS-MHL-${options.reportId}-${crypto.randomBytes(4).toString('hex')}@gmail.com>`;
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

    // Phase 12: Attach original road image evidence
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
    // Gmail POP3/IMAP/REST polling placeholder for production environment
    return null;
  }

  async getThread(_threadId: string): Promise<IncomingEmailMessage[]> {
    return [];
  }

  async syncReplies(): Promise<SyncRepliesResult> {
    return {
      matchedReplies: [],
      unmatchedEmails: [],
    };
  }
}
