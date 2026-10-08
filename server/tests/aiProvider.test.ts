import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  MockAIProvider,
  OpenAIProvider,
  AIProviderError,
} from '../src/services/AIProvider.js';

describe('MockAIProvider Scenarios', () => {
  const dummyBuffer = Buffer.from('mock-jpeg-bytes');

  it('handles valid_pothole scenario', async () => {
    const provider = new MockAIProvider('valid_pothole');
    const result = await provider.analyzeRoadImage({
      imageBuffer: dummyBuffer,
      mimeType: 'image/jpeg',
    });

    expect(result.analysis.assessment).toBe('damaged');
    expect(result.analysis.damage_type).toBe('pothole');
    expect(result.analysis.severity).toBe('high');
    expect(result.meta.provider).toBe('mock-ai-provider');
    expect(result.meta.model).toBe('mock-vision-v1');
  });

  it('handles valid_clean_road scenario', async () => {
    const provider = new MockAIProvider('valid_clean_road');
    const result = await provider.analyzeRoadImage({
      imageBuffer: dummyBuffer,
      mimeType: 'image/jpeg',
    });

    expect(result.analysis.assessment).toBe('undamaged');
    expect(result.analysis.damage_type).toBeNull();
  });

  it('handles ambiguous scenario', async () => {
    const provider = new MockAIProvider('ambiguous');
    const result = await provider.analyzeRoadImage({
      imageBuffer: dummyBuffer,
      mimeType: 'image/jpeg',
    });

    expect(result.analysis.assessment).toBe('review');
    expect(result.analysis.severity).toBe('unknown');
  });

  it('handles rejected image scenario', async () => {
    const provider = new MockAIProvider('rejected');
    const result = await provider.analyzeRoadImage({
      imageBuffer: dummyBuffer,
      mimeType: 'image/jpeg',
    });

    expect(result.analysis.image_quality).toBe('rejected');
    expect(result.analysis.assessment).toBe('review');
  });

  it('handles malformed_json scenario throwing AI_INVALID_JSON', async () => {
    const provider = new MockAIProvider('malformed_json');
    await expect(
      provider.analyzeRoadImage({ imageBuffer: dummyBuffer, mimeType: 'image/jpeg' })
    ).rejects.toThrow(AIProviderError);

    try {
      await provider.analyzeRoadImage({ imageBuffer: dummyBuffer, mimeType: 'image/jpeg' });
    } catch (err: unknown) {
      expect((err as AIProviderError).code).toBe('AI_INVALID_JSON');
    }
  });

  it('handles invalid_enum scenario throwing AI_SCHEMA_REJECTED', async () => {
    const provider = new MockAIProvider('invalid_enum');
    try {
      await provider.analyzeRoadImage({ imageBuffer: dummyBuffer, mimeType: 'image/jpeg' });
      expect.fail('Should have thrown');
    } catch (err: unknown) {
      expect((err as AIProviderError).code).toBe('AI_SCHEMA_REJECTED');
    }
  });

  it('handles contradictory scenario throwing AI_SCHEMA_REJECTED', async () => {
    const provider = new MockAIProvider('contradictory');
    try {
      await provider.analyzeRoadImage({ imageBuffer: dummyBuffer, mimeType: 'image/jpeg' });
      expect.fail('Should have thrown');
    } catch (err: unknown) {
      expect((err as AIProviderError).code).toBe('AI_SCHEMA_REJECTED');
    }
  });

  it('handles timeout scenario throwing AI_TIMEOUT', async () => {
    const provider = new MockAIProvider('timeout');
    try {
      await provider.analyzeRoadImage({ imageBuffer: dummyBuffer, mimeType: 'image/jpeg' });
      expect.fail('Should have thrown');
    } catch (err: unknown) {
      expect((err as AIProviderError).code).toBe('AI_TIMEOUT');
      expect((err as AIProviderError).statusCode).toBe(503);
    }
  });

  it('handles unavailable scenario throwing AI_UNAVAILABLE', async () => {
    const provider = new MockAIProvider('unavailable');
    try {
      await provider.analyzeRoadImage({ imageBuffer: dummyBuffer, mimeType: 'image/jpeg' });
      expect.fail('Should have thrown');
    } catch (err: unknown) {
      expect((err as AIProviderError).code).toBe('AI_UNAVAILABLE');
      expect((err as AIProviderError).statusCode).toBe(503);
    }
  });
});

describe('OpenAIProvider Configuration & Error Handling', () => {
  const dummyBuffer = Buffer.from('test-image-data');

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('throws an error if instantiated without an API key', () => {
    expect(() => new OpenAIProvider('', 'gpt-4o')).toThrow(
      /OpenAIProvider requires an AI_API_KEY/
    );
  });

  it('retries transient 503 errors up to maxRetries and throws AI_UNAVAILABLE on failure', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 503,
      statusText: 'Service Unavailable',
    });
    vi.stubGlobal('fetch', fetchMock);

    const provider = new OpenAIProvider('fake-key', 'gpt-4o', 1000, 2);

    try {
      await provider.analyzeRoadImage({
        imageBuffer: dummyBuffer,
        mimeType: 'image/jpeg',
      });
      expect.fail('Should have thrown');
    } catch (err: unknown) {
      expect((err as AIProviderError).code).toBe('AI_UNAVAILABLE');
      expect(fetchMock).toHaveBeenCalledTimes(2); // Retried once
    }
  });
});
