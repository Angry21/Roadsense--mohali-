import { readFileSync } from 'fs';
import { resolve } from 'path';
import type { Authority, RouteFallbackChannel } from '@roadsense/shared';

/**
 * Mohali authority registry loader.
 * Reads data/mohali-authorities.json from the repo root.
 * This is the ONLY authoritative source for official complaint channels.
 *
 * INVARIANTS:
 * - No authority, channel, or route may be invented outside this registry.
 * - Every route and fallback must carry verification metadata and source provenance.
 */

export interface MohaliBoundingBox {
  latMin: number;
  latMax: number;
  lonMin: number;
  lonMax: number;
}

export interface MohaliServiceArea {
  description: string;
  strategy: string;
  boundingBox: MohaliBoundingBox;
  notes: string;
}

export interface AuthorityRegistry {
  registryVersion: string;
  verifiedAt: string;
  notes: string;
  authorities: Authority[];
  mohaliServiceArea: MohaliServiceArea;
}

let _cache: AuthorityRegistry | null = null;

/**
 * Load and cache the authority registry.
 * Throws if the file is missing or malformed.
 */
export function loadAuthorityRegistry(): AuthorityRegistry {
  if (_cache) return _cache;

  // Resolve relative to project root (two levels up from server/src/registry)
  const registryPath = resolve(__dirname, '../../../data/mohali-authorities.json');

  let raw: string;
  try {
    raw = readFileSync(registryPath, 'utf-8');
  } catch (err) {
    throw new Error(
      `Authority registry file not found at ${registryPath}. ` +
        `Ensure data/mohali-authorities.json exists. Original: ${String(err)}`
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    throw new Error(`Authority registry JSON is malformed: ${String(err)}`);
  }

  // Strict structural validation
  if (!isValidRegistry(parsed)) {
    throw new Error('Authority registry does not match expected structure.');
  }

  _cache = parsed as AuthorityRegistry;
  return _cache;
}

/**
 * Clear the registry cache (useful in tests).
 */
export function clearRegistryCache(): void {
  _cache = null;
}

/**
 * Set an explicit registry in cache (useful in tests).
 */
export function setRegistryCache(registry: AuthorityRegistry | null): void {
  _cache = registry;
}

/**
 * Get an authority by ID from the registry.
 */
export function getAuthority(id: string): Authority | undefined {
  const registry = loadAuthorityRegistry();
  return registry.authorities.find((a) => a.id === id);
}

/**
 * Get the Mohali service area configuration.
 */
export function getMohaliServiceArea(): MohaliServiceArea {
  const registry = loadAuthorityRegistry();
  return registry.mohaliServiceArea;
}

/**
 * Extract verified fallback channels from the registry.
 * Returns state-wide or designated fallback channels for unrouted situations.
 */
export function getFallbackChannels(): RouteFallbackChannel[] {
  try {
    const registry = loadAuthorityRegistry();
    const fallbackAuth = registry.authorities.find((a) => a.id === 'punjab-lg-general') || registry.authorities[0];
    if (!fallbackAuth) return [];

    return fallbackAuth.channels.map((ch) => ({
      authorityId: fallbackAuth.id,
      authorityName: fallbackAuth.name,
      channel: {
        type: ch.type,
        label: ch.label,
        url: ch.url,
        value: ch.value,
      },
      sourceUrl: ch.sourceUrl,
      verifiedAt: ch.verifiedAt,
    }));
  } catch {
    return [];
  }
}

function isValidRegistry(value: unknown): value is AuthorityRegistry {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;

  if (typeof v['registryVersion'] !== 'string' || v['registryVersion'].trim() === '') return false;
  if (typeof v['verifiedAt'] !== 'string' || v['verifiedAt'].trim() === '') return false;
  if (!Array.isArray(v['authorities']) || v['authorities'].length === 0) return false;

  // Validate each authority
  for (const auth of v['authorities']) {
    if (typeof auth !== 'object' || auth === null) return false;
    const a = auth as Record<string, unknown>;
    if (typeof a['id'] !== 'string' || a['id'].trim() === '') return false;
    if (typeof a['name'] !== 'string' || a['name'].trim() === '') return false;
    if (!Array.isArray(a['channels']) || a['channels'].length === 0) return false;

    for (const channel of a['channels']) {
      if (typeof channel !== 'object' || channel === null) return false;
      const ch = channel as Record<string, unknown>;
      if (typeof ch['type'] !== 'string' || typeof ch['label'] !== 'string') return false;
      if (typeof ch['sourceUrl'] !== 'string' || typeof ch['verifiedAt'] !== 'string') return false;
      // Must have at least a url or a value
      if (!ch['url'] && !ch['value']) return false;
    }
  }

  // Validate service area bounding box
  if (typeof v['mohaliServiceArea'] !== 'object' || v['mohaliServiceArea'] === null) return false;
  const sa = v['mohaliServiceArea'] as Record<string, unknown>;
  if (typeof sa['boundingBox'] !== 'object' || sa['boundingBox'] === null) return false;
  const bb = sa['boundingBox'] as Record<string, unknown>;

  const latMin = bb['latMin'];
  const latMax = bb['latMax'];
  const lonMin = bb['lonMin'];
  const lonMax = bb['lonMax'];

  if (
    typeof latMin !== 'number' ||
    typeof latMax !== 'number' ||
    typeof lonMin !== 'number' ||
    typeof lonMax !== 'number' ||
    !Number.isFinite(latMin) ||
    !Number.isFinite(latMax) ||
    !Number.isFinite(lonMin) ||
    !Number.isFinite(lonMax) ||
    latMin >= latMax ||
    lonMin >= lonMax
  ) {
    return false;
  }

  return true;
}
