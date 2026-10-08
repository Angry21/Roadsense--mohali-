import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import request from 'supertest';
import { app } from '../src/index.js';
import { setAIProvider, MockAIProvider } from '../src/services/AIProvider.js';

describe('POST /api/analyze Route', () => {
  let mockProvider: MockAIProvider;

  beforeEach(() => {
    mockProvider = new MockAIProvider('valid_pothole');
    setAIProvider(mockProvider);
  });

  afterEach(() => {
    setAIProvider(null);
    vi.restoreAllMocks();
  });

  it('accepts valid multipart JPEG upload and returns 200 with RoadAnalysis', async () => {
    const fakeImageBuffer = Buffer.from('fake-road-image-bytes-jpeg');

    const res = await request(app)
      .post('/api/analyze')
      .set('X-Request-ID', 'test-req-123')
      .attach('image', fakeImageBuffer, 'pothole.jpg');

    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.requestId).toBe('test-req-123');
    expect(res.body.analysis).toBeDefined();
    expect(res.body.analysis.assessment).toBe('damaged');
    expect(res.body.analysis.damage_type).toBe('pothole');
    expect(res.body.meta).toBeDefined();
    expect(res.body.meta.provider).toBe('mock-ai-provider');
  });

  it('rejects request without image file with 400 and IMG_REQUIRED', async () => {
    const res = await request(app)
      .post('/api/analyze')
      .send({ note: 'no image provided' });

    expect(res.status).toBe(400);
    expect(res.body.ok).toBe(false);
    expect(res.body.error.code).toBe('IMG_REQUIRED');
  });

  it('rejects unsupported MIME type (e.g. text/plain) with 400 and IMG_INVALID', async () => {
    const textBuffer = Buffer.from('this is plain text, not an image');

    const res = await request(app)
      .post('/api/analyze')
      .attach('image', textBuffer, 'document.txt');

    expect(res.status).toBe(400);
    expect(res.body.ok).toBe(false);
    expect(res.body.error.code).toBe('IMG_INVALID');
  });

  it('rejects empty image buffer with 400 and IMG_INVALID', async () => {
    const emptyBuffer = Buffer.from('');

    const res = await request(app)
      .post('/api/analyze')
      .attach('image', emptyBuffer, 'empty.jpg');

    expect(res.status).toBe(400);
    expect(res.body.ok).toBe(false);
    expect(res.body.error.code).toBe('IMG_INVALID');
  });

  it('handles AI provider timeout returning 503 and AI_TIMEOUT', async () => {
    mockProvider.setScenario('timeout');
    const fakeImageBuffer = Buffer.from('test-image-bytes');

    const res = await request(app)
      .post('/api/analyze')
      .attach('image', fakeImageBuffer, 'road.jpg');

    expect(res.status).toBe(503);
    expect(res.body.ok).toBe(false);
    expect(res.body.error.code).toBe('AI_TIMEOUT');
    expect(res.body.requestId).toBeDefined();
  });

  it('handles AI provider unavailable returning 503 and AI_UNAVAILABLE', async () => {
    mockProvider.setScenario('unavailable');
    const fakeImageBuffer = Buffer.from('test-image-bytes');

    const res = await request(app)
      .post('/api/analyze')
      .attach('image', fakeImageBuffer, 'road.jpg');

    expect(res.status).toBe(503);
    expect(res.body.ok).toBe(false);
    expect(res.body.error.code).toBe('AI_UNAVAILABLE');
  });

  it('handles malformed AI output returning 422 and AI_INVALID_JSON', async () => {
    mockProvider.setScenario('malformed_json');
    const fakeImageBuffer = Buffer.from('test-image-bytes');

    const res = await request(app)
      .post('/api/analyze')
      .attach('image', fakeImageBuffer, 'road.jpg');

    expect(res.status).toBe(422);
    expect(res.body.ok).toBe(false);
    expect(res.body.error.code).toBe('AI_INVALID_JSON');
  });

  it('propagates request ID correctly in headers and body', async () => {
    const customId = 'my-custom-analysis-req-456';
    const fakeImageBuffer = Buffer.from('test-image-bytes');

    const res = await request(app)
      .post('/api/analyze')
      .set('X-Request-ID', customId)
      .attach('image', fakeImageBuffer, 'road.jpg');

    expect(res.status).toBe(200);
    expect(res.headers['x-request-id']).toBe(customId);
    expect(res.body.requestId).toBe(customId);
  });
});

describe('CRITICAL FULL-FRAME INVARIANT SERVER TESTS', () => {
  it('guarantees that the complete uncropped source image buffer reaches the AI provider unmodified', async () => {
    let capturedBuffer: Buffer | null = null;
    let capturedMime: string | null = null;

    const spyProvider = {
      name: 'spy-provider',
      model: 'spy-model',
      async analyzeRoadImage(input: { imageBuffer: Buffer; mimeType: string }) {
        capturedBuffer = input.imageBuffer;
        capturedMime = input.mimeType;
        return {
          analysis: {
            image_quality: 'acceptable' as const,
            assessment: 'damaged' as const,
            damage_type: 'pothole' as const,
            severity: 'high' as const,
            description: 'Spy test description.',
            reason: 'Spy test reason.',
          },
          meta: {
            provider: 'spy-provider',
            model: 'spy-model',
            schemaVersion: '1.0',
            promptVersion: '1.0',
          },
        };
      },
    };

    setAIProvider(spyProvider);

    const originalData = Buffer.from('EXACT-SOURCE-FULL-FRAME-IMAGE-PAYLOAD-UNMODIFIED');
    const res = await request(app)
      .post('/api/analyze')
      .attach('image', originalData, 'full_frame_evidence.jpg');

    expect(res.status).toBe(200);

    // Invariant: The buffer entering the provider must match the source byte-for-byte
    expect(capturedBuffer).not.toBeNull();
    expect(capturedBuffer?.equals(originalData)).toBe(true);
    expect(capturedBuffer?.length).toBe(originalData.length);
    expect(capturedMime).toBe('image/jpeg');

    setAIProvider(null);
  });
});

describe('SECURITY & LEAK CHECKS', () => {
  it('never leaks API keys or internal credentials in responses', async () => {
    setAIProvider(new MockAIProvider('valid_pothole'));
    const fakeImageBuffer = Buffer.from('test-image-bytes');
    const res = await request(app)
      .post('/api/analyze')
      .attach('image', fakeImageBuffer, 'road.jpg');

    const jsonString = JSON.stringify(res.body);
    expect(jsonString).not.toContain('AI_API_KEY');
    expect(jsonString).not.toContain('sk-');
    expect(jsonString).not.toContain('Bearer');
    setAIProvider(null);
  });
});
