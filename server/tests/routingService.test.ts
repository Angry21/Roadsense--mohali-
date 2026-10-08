import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  MohaliRoutingService,
  setRoutingProvider,
} from '../src/services/RoutingProvider.js';
import {
  setRegistryCache,
  clearRegistryCache,
  type AuthorityRegistry,
} from '../src/registry/authorityRegistry.js';

describe('MohaliRoutingService Unit & Invariant Tests', () => {
  let service: MohaliRoutingService;

  beforeEach(() => {
    clearRegistryCache();
    service = new MohaliRoutingService();
    setRoutingProvider(service);
  });

  afterEach(() => {
    clearRegistryCache();
    setRoutingProvider(null);
  });

  describe('Coordinate Validation', () => {
    it('accepts valid Mohali coordinate and returns routed status', async () => {
      const res = await service.resolve(30.7046, 76.7179, 15);
      expect(res.status).toBe('routed');
      expect(res.route).toBeDefined();
      expect(res.route?.authorityId).toBe('mc-mohali-general');
      expect(res.route?.authorityName).toContain('Municipal Corporation SAS Nagar');
      expect(res.source).toBeDefined();
      expect(res.source?.sourceUrl).toBeDefined();
      expect(res.source?.verifiedAt).toBeDefined();
      expect(res.limitations).toBeDefined();
      expect(res.limitations?.some((l) => l.includes('does not prove exact road ownership'))).toBe(true);
    });

    it('rejects latitude greater than 90 with unrouted fail-closed', async () => {
      const res = await service.resolve(90.1, 76.7179, 10);
      expect(res.status).toBe('unrouted');
      expect(res.reason).toContain('outside valid range');
      expect(res.fallbackChannels).toBeDefined();
    });

    it('rejects latitude less than -90 with unrouted fail-closed', async () => {
      const res = await service.resolve(-90.1, 76.7179, 10);
      expect(res.status).toBe('unrouted');
      expect(res.reason).toContain('outside valid range');
    });

    it('rejects longitude greater than 180 with unrouted fail-closed', async () => {
      const res = await service.resolve(30.7046, 180.1, 10);
      expect(res.status).toBe('unrouted');
      expect(res.reason).toContain('outside valid range');
    });

    it('rejects longitude less than -180 with unrouted fail-closed', async () => {
      const res = await service.resolve(30.7046, -180.1, 10);
      expect(res.status).toBe('unrouted');
      expect(res.reason).toContain('outside valid range');
    });

    it('rejects NaN latitude or longitude with unrouted fail-closed', async () => {
      const res1 = await service.resolve(NaN, 76.7179, 10);
      expect(res1.status).toBe('unrouted');
      expect(res1.reason).toContain('must be valid');

      const res2 = await service.resolve(30.7046, NaN, 10);
      expect(res2.status).toBe('unrouted');
      expect(res2.reason).toContain('must be valid');
    });

    it('rejects Infinity latitude or longitude with unrouted fail-closed', async () => {
      const res = await service.resolve(Infinity, 76.7179, 10);
      expect(res.status).toBe('unrouted');
      expect(res.reason).toContain('must be valid');
    });

    it('rejects non-numeric coordinates with unrouted fail-closed', async () => {
      const res = await service.resolve('30.7046' as unknown as number, 76.7179, 10);
      expect(res.status).toBe('unrouted');
      expect(res.reason).toContain('must be valid');
    });
  });

  describe('Accuracy Validation & Ambiguity Circle Check', () => {
    it('accepts positive accuracy with valid route', async () => {
      const res = await service.resolve(30.7046, 76.7179, 12);
      expect(res.status).toBe('routed');
    });

    it('accepts zero accuracy (ideal theoretical GPS)', async () => {
      const res = await service.resolve(30.7046, 76.7179, 0);
      expect(res.status).toBe('routed');
    });

    it('rejects negative accuracy with unrouted fail-closed', async () => {
      const res = await service.resolve(30.7046, 76.7179, -5);
      expect(res.status).toBe('unrouted');
      expect(res.reason).toContain('cannot be negative');
    });

    it('rejects NaN or non-numeric accuracy with unrouted fail-closed', async () => {
      const res = await service.resolve(30.7046, 76.7179, NaN);
      expect(res.status).toBe('unrouted');
      expect(res.reason).toContain('Location accuracy must be a valid');
    });

    it('fails closed when accuracy is excessively large (> 5000m)', async () => {
      const res = await service.resolve(30.7046, 76.7179, 5500);
      expect(res.status).toBe('unrouted');
      expect(res.reason).toContain('exceeds maximum allowable threshold');
    });

    it('fails closed when accuracy circle crosses service area boundary (ambiguous boundary)', async () => {
      // Bounding box latMin is 30.65.
      // Point 30.6502 is ~22m inside the boundary.
      // With accuracyMeters = 200m, the uncertainty circle clearly crosses latMin!
      const res = await service.resolve(30.6502, 76.7179, 200);
      expect(res.status).toBe('unrouted');
      expect(res.reason).toContain('intersects the supported Mohali service-area boundary');
      expect(res.fallbackChannels).toBeDefined();
    });
  });

  describe('Service Area Bounding Box Checks', () => {
    it('returns unrouted for point clearly outside Mohali (e.g. Delhi coordinates)', async () => {
      const res = await service.resolve(28.6139, 77.209, 10);
      expect(res.status).toBe('unrouted');
      expect(res.reason).toContain('outside the supported Mohali service area');
      expect(res.fallbackChannels?.length).toBeGreaterThan(0);
    });

    it('returns unrouted for point north of Mohali boundary (lat 30.85)', async () => {
      const res = await service.resolve(30.85, 76.7179, 10);
      expect(res.status).toBe('unrouted');
      expect(res.reason).toContain('outside the supported Mohali service area');
    });

    it('returns unrouted for point west of Mohali boundary (lon 76.60)', async () => {
      const res = await service.resolve(30.7046, 76.6, 10);
      expect(res.status).toBe('unrouted');
      expect(res.reason).toContain('outside the supported Mohali service area');
    });
  });

  describe('Registry Integrity & Provenance', () => {
    it('returns unrouted if registry is completely empty or missing MC authority', async () => {
      const brokenRegistry: AuthorityRegistry = {
        registryVersion: '1.0',
        verifiedAt: '2026-10-07',
        notes: 'Broken',
        authorities: [],
        mohaliServiceArea: {
          description: 'test',
          strategy: 'bounding-box',
          boundingBox: { latMin: 30.65, latMax: 30.78, lonMin: 76.68, lonMax: 76.82 },
          notes: 'test',
        },
      };

      setRegistryCache(brokenRegistry);

      const res = await service.resolve(30.7046, 76.7179, 10);
      expect(res.status).toBe('unrouted');
    });

    it('attaches verified source and limitations without claiming road ownership', async () => {
      const res = await service.resolve(30.7046, 76.7179, 10);
      expect(res.status).toBe('routed');
      expect(res.source?.registryVersion).toBe('1.0');
      expect(res.source?.verifiedAt).toBeDefined();
      expect(res.source?.sourceUrl).toContain('punjab.gov.in');

      // Crucial legal requirement: limitation must be explicitly present
      expect(res.limitations).toBeDefined();
      expect(res.limitations?.some((l) => l.includes('does not prove exact road ownership'))).toBe(true);
    });
  });
});
