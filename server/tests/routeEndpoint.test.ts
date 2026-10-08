import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import { app } from '../src/index.js';
import {
  clearRegistryCache,
  setRegistryCache,
} from '../src/registry/authorityRegistry.js';
import { setRoutingProvider } from '../src/services/RoutingProvider.js';

describe('POST /api/route Integration & Security Tests', () => {
  beforeEach(() => {
    clearRegistryCache();
    setRoutingProvider(null);
  });

  afterEach(() => {
    clearRegistryCache();
    setRoutingProvider(null);
  });

  it('returns 200 with status "routed" for valid Mohali coordinates', async () => {
    const res = await request(app)
      .post('/api/route')
      .send({
        latitude: 30.7046,
        longitude: 76.7179,
        accuracyMeters: 12,
      });

    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.status).toBe('routed');
    expect(res.body.route).toBeDefined();
    expect(res.body.route.authorityId).toBe('mc-mohali-general');
    expect(res.body.route.authorityName).toContain('Municipal Corporation SAS Nagar');
    expect(res.body.route.channel.type).toBe('portal');
    expect(res.body.route.channel.url).toContain('punjab.gov.in');
    expect(res.body.reason).toContain('inside the RoadSense-supported Mohali');
    expect(res.body.source.registryVersion).toBe('1.0');
    expect(res.body.limitations).toBeInstanceOf(Array);
    expect(res.body.limitations[0]).toContain('does not prove exact road ownership');
    expect(res.body.requestId).toBeDefined();
    expect(res.headers['x-request-id']).toBe(res.body.requestId);
  });

  it('returns 200 with status "unrouted" for coordinates outside Mohali', async () => {
    const res = await request(app)
      .post('/api/route')
      .send({
        latitude: 28.6139, // New Delhi
        longitude: 77.209,
        accuracyMeters: 10,
      });

    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.status).toBe('unrouted');
    expect(res.body.reason).toContain('outside the supported Mohali service area');
    expect(res.body.fallbackChannels).toBeInstanceOf(Array);
    expect(res.body.fallbackChannels.length).toBeGreaterThan(0);
    expect(res.body.requestId).toBeDefined();
  });

  it('fails closed when accuracy circle crosses the service boundary', async () => {
    const res = await request(app)
      .post('/api/route')
      .send({
        latitude: 30.6502, // Near southern boundary
        longitude: 76.7179,
        accuracyMeters: 250, // Circle crosses boundary
      });

    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.status).toBe('unrouted');
    expect(res.body.reason).toContain('intersects the supported Mohali service-area boundary');
    expect(res.body.fallbackChannels).toBeDefined();
  });

  it('fails closed on invalid coordinates without crashing', async () => {
    const res = await request(app)
      .post('/api/route')
      .send({
        latitude: 'not-a-number',
        longitude: 76.7179,
        accuracyMeters: 10,
      });

    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.status).toBe('unrouted');
    expect(res.body.reason).toContain('must be valid');
    expect(res.body.fallbackChannels).toBeDefined();
  });

  it('propagates custom X-Request-ID in response header and body', async () => {
    const customReqId = 'custom-m4-route-test-789';
    const res = await request(app)
      .post('/api/route')
      .set('X-Request-ID', customReqId)
      .send({
        latitude: 30.7046,
        longitude: 76.7179,
        accuracyMeters: 10,
      });

    expect(res.status).toBe(200);
    expect(res.body.requestId).toBe(customReqId);
    expect(res.headers['x-request-id']).toBe(customReqId);
  });

  describe('SECURITY INVARIANT TESTS', () => {
    it('strictly ignores client-supplied authorityId and sourceUrl overrides', async () => {
      // Malicious attempt: client tries to spoof authority and override sourceUrl
      const res = await request(app)
        .post('/api/route')
        .send({
          latitude: 30.7046,
          longitude: 76.7179,
          accuracyMeters: 10,
          authorityId: 'hacked-fake-authority',
          authorityName: 'Hacked Fake Department',
          sourceUrl: 'https://malicious-spoofed-site.example.com',
          registryVersion: '99.99',
          limitations: ['Fake ownership claim'],
        });

      expect(res.status).toBe(200);
      expect(res.body.ok).toBe(true);
      expect(res.body.status).toBe('routed');

      // Must be the official registry authority, NOT the spoofed one
      expect(res.body.route.authorityId).toBe('mc-mohali-general');
      expect(res.body.route.authorityName).toContain('Municipal Corporation SAS Nagar');
      expect(res.body.source.sourceUrl).not.toContain('malicious-spoofed-site');
      expect(res.body.source.registryVersion).toBe('1.0');
      expect(res.body.limitations[0]).toContain('does not prove exact road ownership');
    });

    it('never returns fake road ownership claims in response', async () => {
      const res = await request(app)
        .post('/api/route')
        .send({
          latitude: 30.7046,
          longitude: 76.7179,
          accuracyMeters: 10,
        });

      const responseString = JSON.stringify(res.body).toLowerCase();
      expect(responseString).not.toContain('confirmed road owner');
      expect(responseString).not.toContain('legal owner');
      expect(responseString).toContain('does not prove exact road ownership');
    });
  });
});
