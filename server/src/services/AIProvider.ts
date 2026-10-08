/**
 * AI Provider Adapter Architecture.
 *
 * Provides:
 * - AIProvider interface
 * - OpenAIProvider (real vision API adapter)
 * - MockAIProvider (deterministic test adapter)
 * - Provider factory (getAIProvider)
 *
 * CRITICAL INVARIANTS:
 * - The input must ALWAYS represent the FULL image buffer — no cropping or masking.
 * - The route never talks directly to any vendor SDK; all AI logic is isolated here.
 * - No secrets or raw vendor credentials leak across this boundary.
 */

import type { RoadAnalysis, AnalysisMeta } from '@roadsense/shared';
import { config } from '../config/index.js';
import {
  SYSTEM_PROMPT,
  USER_PROMPT,
  validateRoadAnalysisJson,
  SchemaValidationError,
} from './aiSchema.js';
import { LocalYOLOProvider } from './ai/LocalYOLOProvider.js';

export { LocalYOLOProvider };

export interface AIProviderInput {
  imageBuffer: Buffer;
  mimeType: string;
  requestId?: string;
  mockScenario?: string;
}

export interface AIProviderResult {
  analysis: RoadAnalysis;
  meta: AnalysisMeta;
}

export interface AIProvider {
  name: string;
  model: string;
  analyzeRoadImage(input: AIProviderInput): Promise<AIProviderResult>;
}

export class AIProviderError extends Error {
  constructor(
    public readonly code:
      | 'AI_TIMEOUT'
      | 'AI_UNAVAILABLE'
      | 'AI_INVALID_JSON'
      | 'AI_SCHEMA_REJECTED'
      | 'AI_REVIEW',
    message: string,
    public readonly statusCode: number = 503
  ) {
    super(message);
    this.name = 'AIProviderError';
  }
}

/**
 * Mock AI Provider for deterministic testing and local development without paid API keys.
 */
export type MockScenario =
  | 'valid_pothole'
  | 'valid_clean_road'
  | 'ambiguous'
  | 'rejected'
  | 'malformed_json'
  | 'invalid_enum'
  | 'contradictory'
  | 'timeout'
  | 'unavailable';

export class MockAIProvider implements AIProvider {
  public readonly name = 'mock-ai-provider';
  public readonly model = 'mock-vision-v1';

  constructor(private defaultScenario: MockScenario = 'valid_pothole') {}

  public setScenario(scenario: MockScenario): void {
    this.defaultScenario = scenario;
  }

  async analyzeRoadImage(input: AIProviderInput): Promise<AIProviderResult> {
    const scenario = (input.mockScenario as MockScenario) || this.defaultScenario;

    if (scenario === 'timeout') {
      throw new AIProviderError(
        'AI_TIMEOUT',
        'Road image analysis took too long. Please try again.',
        503
      );
    }

    if (scenario === 'unavailable') {
      throw new AIProviderError(
        'AI_UNAVAILABLE',
        'AI vision provider is temporarily unavailable. Please try again.',
        503
      );
    }

    let rawOutput: unknown;

    switch (scenario) {
      case 'valid_pothole':
        rawOutput = {
          image_quality: 'acceptable',
          assessment: 'damaged',
          damage_type: 'pothole',
          severity: 'high',
          description: 'A visible cavity and broken pavement are present on the road surface.',
          reason: 'The image shows a distinct road-surface depression with broken asphalt edges.',
        };
        break;

      case 'valid_clean_road':
        rawOutput = {
          image_quality: 'acceptable',
          assessment: 'undamaged',
          damage_type: null,
          severity: null,
          description: 'The visible road surface is intact and free of significant defects.',
          reason: 'No depressions, cracking, or surface failure were observed.',
        };
        break;

      case 'ambiguous':
        rawOutput = {
          image_quality: 'acceptable',
          assessment: 'review',
          damage_type: 'other',
          severity: 'unknown',
          description: 'Surface irregularity is partially visible, but water or shadow obscures detail.',
          reason: 'Pavement condition cannot be reliably classified from this angle.',
        };
        break;

      case 'rejected':
        rawOutput = {
          image_quality: 'rejected',
          assessment: 'review',
          damage_type: null,
          severity: 'unknown',
          description: 'Image is blurred, out of focus, or does not clearly show a road surface.',
          reason: 'Insufficient optical clarity for reliable road assessment.',
        };
        break;

      case 'malformed_json':
        rawOutput = '{"image_quality": "acceptable", "assessment": "damaged", BROKEN_JSON';
        break;

      case 'invalid_enum':
        rawOutput = {
          image_quality: 'acceptable',
          assessment: 'completely_destroyed', // Invalid enum value
          damage_type: 'pothole',
          severity: 'extreme',
          description: 'Invalid enum output test.',
          reason: 'Testing schema rejection.',
        };
        break;

      case 'contradictory':
        rawOutput = {
          image_quality: 'acceptable',
          assessment: 'undamaged',
          damage_type: 'pothole', // Contradiction: undamaged with damage_type
          severity: 'low',
          description: 'Contradiction test.',
          reason: 'Testing logical invariant violation.',
        };
        break;

      default:
        rawOutput = {
          image_quality: 'acceptable',
          assessment: 'damaged',
          damage_type: 'pothole',
          severity: 'high',
          description: 'Road damage detected.',
          reason: 'Depression present.',
        };
    }

    try {
      const validated = validateRoadAnalysisJson(rawOutput);
      return {
        analysis: validated,
        meta: {
          provider: this.name,
          model: this.model,
          schemaVersion: config.schemaVersion,
          promptVersion: config.promptVersion,
        },
      };
    } catch (err) {
      if (err instanceof SchemaValidationError) {
        throw new AIProviderError(err.code, err.message, 422);
      }
      throw err;
    }
  }
}

/**
 * Real OpenAI Vision API Provider.
 * Sends the full uncropped image to OpenAI's vision endpoint.
 */
export class OpenAIProvider implements AIProvider {
  public readonly name = 'openai-provider';
  public readonly model: string;

  constructor(
    private readonly apiKey: string = config.aiApiKey,
    modelName: string = config.aiModel,
    private readonly timeoutMs: number = config.aiTimeoutMs,
    private readonly maxRetries: number = config.aiMaxRetries
  ) {
    this.model = modelName;
    if (!this.apiKey) {
      throw new Error(
        'OpenAIProvider requires an AI_API_KEY. None was configured in environment.'
      );
    }
  }

  async analyzeRoadImage(input: AIProviderInput): Promise<AIProviderResult> {
    const base64Data = input.imageBuffer.toString('base64');
    const dataUrl = `data:${input.mimeType};base64,${base64Data}`;

    const requestBody = {
      model: this.model,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content: SYSTEM_PROMPT,
        },
        {
          role: 'user',
          content: [
            {
              type: 'text',
              text: USER_PROMPT,
            },
            {
              type: 'image_url',
              image_url: {
                url: dataUrl,
                detail: 'high',
              },
            },
          ],
        },
      ],
      max_tokens: 600,
      temperature: 0.1, // Near-deterministic output
    };

    let attempt = 0;
    let lastError: Error | null = null;

    while (attempt < this.maxRetries) {
      attempt++;
      const controller = new AbortController();
      const timeoutTimer = setTimeout(() => controller.abort(), this.timeoutMs);

      try {
        const response = await fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${this.apiKey}`,
          },
          body: JSON.stringify(requestBody),
          signal: controller.signal,
        });

        clearTimeout(timeoutTimer);

        if (!response.ok) {
          const status = response.status;
          // Rate limit or server error: eligible for retry
          if ((status === 429 || status >= 500) && attempt < this.maxRetries) {
            await new Promise((res) => setTimeout(res, 1000 * attempt));
            continue;
          }

          throw new AIProviderError(
            'AI_UNAVAILABLE',
            `Vision provider returned error status ${status}.`,
            503
          );
        }

        const data = (await response.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };

        const rawContent = data.choices?.[0]?.message?.content;
        if (!rawContent) {
          throw new AIProviderError(
            'AI_INVALID_JSON',
            'AI provider returned an empty response.',
            422
          );
        }

        const validated = validateRoadAnalysisJson(rawContent);

        return {
          analysis: validated,
          meta: {
            provider: this.name,
            model: this.model,
            schemaVersion: config.schemaVersion,
            promptVersion: config.promptVersion,
          },
        };
      } catch (err: unknown) {
        clearTimeout(timeoutTimer);

        const error = err as { name?: string; message?: string };
        if (error.name === 'AbortError') {
          if (attempt < this.maxRetries) {
            continue;
          }
          throw new AIProviderError(
            'AI_TIMEOUT',
            'Road image analysis took too long. Please try again.',
            503
          );
        }

        if (err instanceof SchemaValidationError) {
          // Schema errors are deterministic: do NOT retry
          throw new AIProviderError(err.code, err.message, 422);
        }

        if (err instanceof AIProviderError) {
          throw err;
        }

        lastError = err as Error;
        if (attempt < this.maxRetries) {
          await new Promise((res) => setTimeout(res, 1000 * attempt));
          continue;
        }
      }
    }

    throw new AIProviderError(
      'AI_UNAVAILABLE',
      lastError?.message || 'AI vision provider is unavailable after retries.',
      503
    );
  }
}

let activeProvider: AIProvider | null = null;

/**
 * Returns the configured AI provider singleton.
 */
export function getAIProvider(): AIProvider {
  if (activeProvider) return activeProvider;

  if (config.aiProvider === 'openai' && config.aiApiKey) {
    activeProvider = new OpenAIProvider();
  } else if (config.aiProvider === 'mock') {
    activeProvider = new MockAIProvider();
  } else {
    // Default to Local YOLO provider
    activeProvider = new LocalYOLOProvider();
  }

  return activeProvider;
}

/**
 * Sets the active AI provider (used in testing).
 */
export function setAIProvider(provider: AIProvider | null): void {
  activeProvider = provider;
}
