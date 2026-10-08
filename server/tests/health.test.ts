import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { app } from '../src/index.js';
import type { Server } from 'http';

let server: Server;

beforeAll(() => {
  server = app.listen(0); // random port for test isolation
});

afterAll(() => {
  server.close();
});

describe('GET /api/health', () => {
  it('returns 200 with correct shape', async () => {
    const res = await request(app).get('/api/health');

    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.service).toBe('roadsense-api');
    expect(typeof res.body.version).toBe('string');
    expect(typeof res.body.environment).toBe('string');
  });

  it('includes X-Request-ID header in response', async () => {
    const res = await request(app).get('/api/health');
    expect(res.headers['x-request-id']).toBeDefined();
  });

  it('echoes a provided X-Request-ID', async () => {
    const myId = 'test-request-id-12345';
    const res = await request(app)
      .get('/api/health')
      .set('X-Request-ID', myId);

    expect(res.headers['x-request-id']).toBe(myId);
  });

  it('does not include any secret fields', async () => {
    const res = await request(app).get('/api/health');
    const body = res.body as Record<string, unknown>;

    expect(body['AI_API_KEY']).toBeUndefined();
    expect(body['MONGODB_URI']).toBeUndefined();
    expect(body['apiKey']).toBeUndefined();
  });
});

describe('Unknown route → 404', () => {
  it('returns 404 with error envelope', async () => {
    const res = await request(app).get('/api/unknown-endpoint');
    expect(res.status).toBe(404);
    expect(res.body.ok).toBe(false);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });
});

describe('Stub routes for later milestones → 503', () => {
  it('POST /api/analyze without file returns 400 IMG_REQUIRED (implemented in M3)', async () => {
    const res = await request(app).post('/api/analyze');
    expect(res.status).toBe(400);
    expect(res.body.ok).toBe(false);
    expect(res.body.error.code).toBe('IMG_REQUIRED');
  });

  it('POST /api/route returns 200 unrouted on empty body (implemented in M4)', async () => {
    const res = await request(app).post('/api/route').send({});
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.status).toBe('unrouted');
  });

  it('GET /api/reports returns valid reports response (implemented in M5)', async () => {
    const res = await request(app).get('/api/reports');
    // Live M5 endpoint: returns 200 if DB/mock available, or 503 if DB unavailable
    expect([200, 503]).toContain(res.status);
    expect(res.body.requestId).toBeDefined();
  });
});
