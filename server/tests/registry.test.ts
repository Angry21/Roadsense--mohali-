import { describe, it, expect, afterEach } from 'vitest';
import { loadAuthorityRegistry, clearRegistryCache } from '../src/registry/authorityRegistry.js';

afterEach(() => {
  clearRegistryCache();
});

describe('Authority registry loader', () => {
  it('loads the registry without throwing', () => {
    const registry = loadAuthorityRegistry();
    expect(registry).toBeDefined();
  });

  it('has a registryVersion string', () => {
    const registry = loadAuthorityRegistry();
    expect(typeof registry.registryVersion).toBe('string');
  });

  it('has at least one authority', () => {
    const registry = loadAuthorityRegistry();
    expect(registry.authorities.length).toBeGreaterThan(0);
  });

  it('mc-mohali-general authority exists', () => {
    const registry = loadAuthorityRegistry();
    const mc = registry.authorities.find((a) => a.id === 'mc-mohali-general');
    expect(mc).toBeDefined();
    expect(mc?.name).toContain('Municipal Corporation');
  });

  it('every authority has at least one channel', () => {
    const registry = loadAuthorityRegistry();
    for (const authority of registry.authorities) {
      expect(authority.channels.length).toBeGreaterThan(0);
    }
  });

  it('every channel has a sourceUrl (source-backed)', () => {
    const registry = loadAuthorityRegistry();
    for (const authority of registry.authorities) {
      for (const channel of authority.channels) {
        expect(typeof channel.sourceUrl).toBe('string');
        expect(channel.sourceUrl.length).toBeGreaterThan(0);
      }
    }
  });

  it('every channel has a verifiedAt date', () => {
    const registry = loadAuthorityRegistry();
    for (const authority of registry.authorities) {
      for (const channel of authority.channels) {
        expect(typeof channel.verifiedAt).toBe('string');
        expect(channel.verifiedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      }
    }
  });

  it('mohaliServiceArea has a bounding box', () => {
    const registry = loadAuthorityRegistry();
    const bb = registry.mohaliServiceArea.boundingBox;
    expect(typeof bb.latMin).toBe('number');
    expect(typeof bb.latMax).toBe('number');
    expect(typeof bb.lonMin).toBe('number');
    expect(typeof bb.lonMax).toBe('number');
  });

  it('returns the same cached instance on second call', () => {
    const first = loadAuthorityRegistry();
    const second = loadAuthorityRegistry();
    expect(first).toBe(second);
  });

  it('getFallbackChannels returns non-empty list of verified fallback channels', async () => {
    const { getFallbackChannels } = await import('../src/registry/authorityRegistry.js');
    const fallbacks = getFallbackChannels();
    expect(fallbacks.length).toBeGreaterThan(0);
    expect(fallbacks[0].authorityId).toBe('punjab-lg-general');
    expect(fallbacks[0].channel.type).toBeDefined();
    expect(fallbacks[0].sourceUrl).toBeDefined();
    expect(fallbacks[0].verifiedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('getAuthority returns requested authority or undefined if missing', async () => {
    const { getAuthority } = await import('../src/registry/authorityRegistry.js');
    const mc = getAuthority('mc-mohali-general');
    expect(mc).toBeDefined();
    expect(mc?.id).toBe('mc-mohali-general');

    const nonExistent = getAuthority('non-existent-authority-id');
    expect(nonExistent).toBeUndefined();
  });

  it('getMohaliServiceArea returns bounding box with valid numeric constraints', async () => {
    const { getMohaliServiceArea } = await import('../src/registry/authorityRegistry.js');
    const serviceArea = getMohaliServiceArea();
    expect(serviceArea.strategy).toBe('bounding-box');
    expect(serviceArea.boundingBox.latMin).toBeLessThan(serviceArea.boundingBox.latMax);
    expect(serviceArea.boundingBox.lonMin).toBeLessThan(serviceArea.boundingBox.lonMax);
  });
});
