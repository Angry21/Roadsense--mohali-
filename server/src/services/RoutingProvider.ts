/**
 * Mohali Service-Area Validation & Source-Backed Complaint Routing Provider.
 *
 * Implements:
 * - Deterministic Mohali supported-area bounding-box check
 * - GPS accuracy circle ambiguity fail-closed resolution
 * - Registry-backed official channel selection
 * - Source provenance metadata attachment
 * - Explicit non-ownership legal limitation disclosure
 *
 * CRITICAL INVARIANTS:
 * - RoadSense MUST NOT claim to determine exact road ownership.
 * - A GPS point inside Mohali does NOT prove MC, PWD, NHAI, or contractor responsibility.
 * - The output is a "SUGGESTED OFFICIAL ROUTE", not "CONFIRMED ROAD OWNER".
 * - Fail closed: when coordinates, accuracy, registry, or boundaries are uncertain, return 'unrouted'.
 */

import type { RouteResult } from '@roadsense/shared';
import {
  loadAuthorityRegistry,
  getFallbackChannels,
  AuthorityRegistry,
} from '../registry/authorityRegistry.js';

export interface RoutingProvider {
  name: string;
  resolve(
    latitude: number,
    longitude: number,
    accuracyMeters: number
  ): Promise<RouteResult>;
}

export class MohaliRoutingService implements RoutingProvider {
  public readonly name = 'mohali-routing-service';

  // Conservative meters-per-degree approximation for WGS-84 at ~30.7° N latitude
  private static readonly METERS_PER_DEGREE_LAT = 111000;
  private static readonly MAX_ACCEPTABLE_ACCURACY_METERS = 5000;

  async resolve(
    latitude: number,
    longitude: number,
    accuracyMeters: number
  ): Promise<RouteResult> {
    const fallbackChannels = getFallbackChannels();

    // 1. Validate Coordinate Values (Fail Closed)
    if (
      typeof latitude !== 'number' ||
      typeof longitude !== 'number' ||
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude)
    ) {
      return {
        status: 'unrouted',
        reason: 'Coordinates must be valid finite numbers.',
        fallbackChannels,
      };
    }

    if (latitude < -90 || latitude > 90) {
      return {
        status: 'unrouted',
        reason: `Latitude ${latitude} is outside valid range [-90, 90].`,
        fallbackChannels,
      };
    }

    if (longitude < -180 || longitude > 180) {
      return {
        status: 'unrouted',
        reason: `Longitude ${longitude} is outside valid range [-180, 180].`,
        fallbackChannels,
      };
    }

    // 2. Validate Accuracy (Fail Closed)
    if (typeof accuracyMeters !== 'number' || !Number.isFinite(accuracyMeters)) {
      return {
        status: 'unrouted',
        reason: 'Location accuracy must be a valid finite number.',
        fallbackChannels,
      };
    }

    if (accuracyMeters < 0) {
      return {
        status: 'unrouted',
        reason: 'Location accuracy cannot be negative.',
        fallbackChannels,
      };
    }

    if (accuracyMeters > MohaliRoutingService.MAX_ACCEPTABLE_ACCURACY_METERS) {
      return {
        status: 'unrouted',
        reason: `Location accuracy (±${Math.round(accuracyMeters)}m) exceeds maximum allowable threshold for reliable service-area resolution.`,
        fallbackChannels,
      };
    }

    // 3. Load & Validate Authority Registry (Fail Closed)
    let registry: AuthorityRegistry;
    try {
      registry = loadAuthorityRegistry();
    } catch {
      return {
        status: 'unrouted',
        reason: 'Official authority registry is currently unavailable or failed verification.',
        fallbackChannels: [],
      };
    }

    const { boundingBox } = registry.mohaliServiceArea;
    const { latMin, latMax, lonMin, lonMax } = boundingBox;

    // 4. Supported Area Check (Conservative Technical Service Envelope)
    const isPointInside =
      latitude >= latMin &&
      latitude <= latMax &&
      longitude >= lonMin &&
      longitude <= lonMax;

    if (!isPointInside) {
      return {
        status: 'unrouted',
        reason: `Location (${latitude.toFixed(4)}°, ${longitude.toFixed(4)}°) is outside the supported Mohali service area (conservative bounds: ${latMin}°–${latMax}° N, ${lonMin}°–${lonMax}° E).`,
        fallbackChannels,
      };
    }

    // 5. GPS Accuracy Circle Ambiguity Check (Fail Closed if uncertainty crosses boundary)
    const deltaLat = accuracyMeters / MohaliRoutingService.METERS_PER_DEGREE_LAT;
    const cosLat = Math.cos((latitude * Math.PI) / 180);
    const deltaLon = accuracyMeters / (MohaliRoutingService.METERS_PER_DEGREE_LAT * Math.max(cosLat, 0.1));

    const crossesBoundary =
      latitude - deltaLat < latMin ||
      latitude + deltaLat > latMax ||
      longitude - deltaLon < lonMin ||
      longitude + deltaLon > lonMax;

    if (crossesBoundary) {
      return {
        status: 'unrouted',
        reason: `Location accuracy circle (±${Math.round(accuracyMeters)}m) intersects the supported Mohali service-area boundary. Uncertainty fails closed to prevent incorrect municipal routing.`,
        fallbackChannels,
      };
    }

    // 6. Source-Backed Municipal Route Selection
    const mcAuthority = registry.authorities.find((a) => a.id === 'mc-mohali-general');
    if (!mcAuthority || mcAuthority.channels.length === 0) {
      return {
        status: 'unrouted',
        reason: 'Municipal Corporation SAS Nagar authority record is missing from the registry.',
        fallbackChannels,
      };
    }

    // Select primary portal channel
    const primaryChannel =
      mcAuthority.channels.find((c) => c.type === 'portal') || mcAuthority.channels[0];

    return {
      status: 'routed',
      route: {
        authorityId: mcAuthority.id,
        authorityName: mcAuthority.name,
        channel: {
          type: primaryChannel.type,
          label: primaryChannel.label,
          url: primaryChannel.url,
          value: primaryChannel.value,
        },
      },
      reason: 'Your coordinates are inside the RoadSense-supported Mohali municipal service area.',
      source: {
        sourceId: primaryChannel.sourceId || 'S-001',
        sourceUrl: primaryChannel.sourceUrl,
        verifiedAt: primaryChannel.verifiedAt,
        registryVersion: registry.registryVersion,
      },
      limitations: [
        'This suggestion does not prove exact road ownership.',
        'This route does not prove exact road ownership.',
        'Road responsibility may belong to Municipal Corporation, PWD, GMADA, NHAI, or private entities.',
      ],
    };
  }
}

let activeRoutingProvider: RoutingProvider | null = null;

export function getRoutingProvider(): RoutingProvider {
  if (!activeRoutingProvider) {
    activeRoutingProvider = new MohaliRoutingService();
  }
  return activeRoutingProvider;
}

export function setRoutingProvider(provider: RoutingProvider | null): void {
  activeRoutingProvider = provider;
}
