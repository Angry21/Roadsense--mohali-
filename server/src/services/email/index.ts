/**
 * Email Service Index and Factory (Phase 10 & 11).
 */

import { config } from '../../config/index.js';
import type { EmailProvider } from './EmailProvider.js';
import { GmailEmailProvider } from './GmailEmailProvider.js';
import { DemoEmailProvider } from './DemoEmailProvider.js';
import type { AuthorityEmailRecipient } from '@roadsense/shared';

export * from './EmailProvider.js';
export * from './GmailEmailProvider.js';
export * from './DemoEmailProvider.js';

let activeEmailProvider: EmailProvider | null = null;
const demoProviderSingleton = new DemoEmailProvider();

export function getEmailProvider(): EmailProvider {
  if (activeEmailProvider) return activeEmailProvider;

  if (
    config.nodeEnv !== 'test' &&
    config.emailProvider === 'gmail' &&
    config.gmailUser &&
    config.gmailAppPassword
  ) {
    activeEmailProvider = new GmailEmailProvider();
  } else {
    // Default to deterministic demo provider (never hit live Gmail SMTP/IMAP implicitly during tests)
    activeEmailProvider = demoProviderSingleton;
  }

  return activeEmailProvider;
}

export function setEmailProvider(provider: EmailProvider | null): void {
  activeEmailProvider = provider;
}

export function getDemoEmailProvider(): DemoEmailProvider {
  return demoProviderSingleton;
}

/**
 * Get active authority recipient configuration (Phase 11).
 * Never claim that a fabricated email address belongs to a government authority.
 */
export function getAuthorityRecipient(): AuthorityEmailRecipient {
  const isOfficial = config.authorityMode === 'official';
  return {
    email: isOfficial ? config.officialAuthorityEmail : config.demoAuthorityEmail,
    mode: config.authorityMode,
    label: isOfficial
      ? 'Official Municipal Corporation Grievance Cell'
      : 'Demonstration Recipient (Demo Authority Inbox)',
    isOfficial,
  };
}
