/**
 * Configuration loader.
 * Reads environment variables and provides typed, validated config.
 * NEVER expose AI_API_KEY or MONGODB_URI to any client-side bundle.
 */

import path from 'path';

// Automatically load .env in Node 20+ environments
try {
  if (typeof process.loadEnvFile === 'function') {
    try {
      process.loadEnvFile();
    } catch {
      try {
        process.loadEnvFile(path.resolve(process.cwd(), '../.env'));
      } catch {
        // .env file not found or already in environment
      }
    }
  }
} catch {
  // Ignore fallback errors
}

function requireEnv(key: string, fallback?: string): string {
  const value = process.env[key] ?? fallback;
  if (value === undefined) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return value;
}

function optionalEnv(key: string, fallback: string): string {
  return process.env[key] ?? fallback;
}

function positiveInt(key: string, fallback: number): number {
  const raw = process.env[key];
  if (raw === undefined) return fallback;
  const parsed = parseInt(raw, 10);
  if (isNaN(parsed) || parsed <= 0) {
    throw new Error(`Environment variable ${key} must be a positive integer, got: ${raw}`);
  }
  return parsed;
}

const config = {
  nodeEnv: optionalEnv('NODE_ENV', 'development') as 'development' | 'production' | 'test',
  port: positiveInt('PORT', 4000),
  clientOrigin: optionalEnv('CLIENT_ORIGIN', 'http://localhost:5173'),
  maxImageBytes: positiveInt('MAX_IMAGE_BYTES', 10_485_760), // 10 MB
  routingRegistryVersion: optionalEnv('ROUTING_REGISTRY_VERSION', '1.0'),

  // AI Vision Provider configuration (Local YOLO, OpenAI, or Mock)
  aiProvider: optionalEnv('AI_PROVIDER', 'yolo') as 'openai' | 'mock' | 'yolo',
  aiApiKey: optionalEnv('AI_API_KEY', ''), // server-side only
  aiModel: optionalEnv('AI_MODEL', 'gpt-4o'),
  aiTimeoutMs: positiveInt('AI_TIMEOUT_MS', 25000),
  aiMaxRetries: positiveInt('AI_MAX_RETRIES', 2),
  schemaVersion: '1.0',
  promptVersion: '1.0',

  // MongoDB Persistence configuration (Milestone 5)
  mongodbUri: optionalEnv('MONGODB_URI', 'mongodb://localhost:27017/roadsense'), // server-side only
  mongodbTimeoutMs: positiveInt('MONGODB_TIMEOUT_MS', 5000),

  // Authority & Grievance routing configuration (Phase 11)
  authorityMode: optionalEnv('AUTHORITY_MODE', 'demo') as 'demo' | 'official',
  demoAuthorityEmail: optionalEnv('DEMO_AUTHORITY_EMAIL', 'onlydemo2112@gmail.com'),
  officialAuthorityEmail: optionalEnv('OFFICIAL_AUTHORITY_EMAIL', 'pgrs.lg@punjab.gov.in'),

  // Email service configuration (Phase 10)
  emailProvider: optionalEnv('EMAIL_PROVIDER', 'demo') as 'demo' | 'gmail',
  gmailUser: optionalEnv('GMAIL_USER', ''),
  gmailAppPassword: optionalEnv('GMAIL_APP_PASSWORD', ''),
  senderName: optionalEnv('ROADSENSE_SENDER_NAME', 'RoadSense Mohali'),
  uploadsDir: optionalEnv('UPLOADS_DIR', path.resolve(process.cwd(), 'uploads')),

  get isProduction() {
    return this.nodeEnv === 'production';
  },

  get isDevelopment() {
    return this.nodeEnv === 'development';
  },

  get isTest() {
    return this.nodeEnv === 'test';
  },
} as const;

// Validate on load in non-test environments
if (!config.isTest) {
  // Confirm port is reasonable
  requireEnv('PORT', String(config.port));
}

export { config };
export type Config = typeof config;
