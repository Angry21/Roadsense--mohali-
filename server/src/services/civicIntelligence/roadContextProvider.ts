/**
 * Road Context Provider.
 *
 * Implements:
 * - OpenStreetMap / Nominatim reverse-geocoding adapter with strict timeout and fallback
 * - Local Mohali sector & arterial corridor database for offline / zero-network resilience
 * - Multi-road ambiguity handling (marks 'unknown' if GPS accuracy is too wide)
 * - Transparent provenance and attribution metadata
 */

import type { RoadContext, RoadClassification, RoadContextProvider } from './civicIntelligenceTypes.js';

/**
 * Local verified road registry for SAS Nagar (Mohali) arterial roads.
 * Used for deterministic testing and fast-path fallback when external services are unreachable.
 */
interface KnownRoadCorridor {
  name: string;
  classification: RoadClassification;
  bounds: {
    latMin: number;
    latMax: number;
    lonMin: number;
    lonMax: number;
  };
  landmark?: string;
  isDivided?: boolean;
  hasServiceRoad?: boolean;
  isNarrowLane?: boolean;
  hasPedestrianInfrastructure?: boolean;
}

const MOHALI_KNOWN_CORRIDORS: KnownRoadCorridor[] = [
  {
    name: 'Airport Road (PR-7)',
    classification: 'major_arterial',
    bounds: { latMin: 30.640, latMax: 30.685, lonMin: 76.700, lonMax: 76.780 },
    landmark: 'Near Airport Road Junction',
    isDivided: true,
    hasServiceRoad: true,
    isNarrowLane: false,
    hasPedestrianInfrastructure: true,
  },
  {
    name: 'Himalaya Marg',
    classification: 'major_arterial',
    bounds: { latMin: 30.700, latMax: 30.725, lonMin: 76.710, lonMax: 76.735 },
    landmark: 'Near Phase 7 / Sector 61',
    isDivided: true,
    hasServiceRoad: false,
    isNarrowLane: false,
    hasPedestrianInfrastructure: true,
  },
  {
    name: 'Sector 70 Internal Ring',
    classification: 'collector_secondary',
    bounds: { latMin: 30.695, latMax: 30.706, lonMin: 76.705, lonMax: 76.719 },
    landmark: 'Sector 70 Residential Belt',
    isDivided: false,
    hasServiceRoad: false,
    isNarrowLane: false,
    hasPedestrianInfrastructure: true,
  },
  {
    name: 'Phase 3B2 Market Access Lane',
    classification: 'residential_local',
    bounds: { latMin: 30.715, latMax: 30.723, lonMin: 76.713, lonMax: 76.722 },
    landmark: 'Phase 3B2 Commercial Market',
    isDivided: false,
    hasServiceRoad: false,
    isNarrowLane: true,
    hasPedestrianInfrastructure: false,
  },
  {
    name: 'Village Sohana Inner Abadi Lane',
    classification: 'narrow_lane',
    bounds: { latMin: 30.686, latMax: 30.694, lonMin: 76.720, lonMax: 76.728 },
    landmark: 'Near Gurudwara Sohana Sahib',
    isDivided: false,
    hasServiceRoad: false,
    isNarrowLane: true,
    hasPedestrianInfrastructure: false,
  },
  {
    name: 'NH-5 / Kharar-Mohali Expressway',
    classification: 'highway_expressway',
    bounds: { latMin: 30.735, latMax: 30.755, lonMin: 76.680, lonMax: 76.705 },
    landmark: 'NH-5 Expressway Corridor',
    isDivided: true,
    hasServiceRoad: true,
    isNarrowLane: false,
    hasPedestrianInfrastructure: false,
  },
];

export class CompositeRoadContextProvider implements RoadContextProvider {
  public readonly name = 'composite-road-context-provider';

  private timeoutMs: number;

  constructor(timeoutMs = 2500) {
    this.timeoutMs = timeoutMs;
  }

  async resolve(latitude: number, longitude: number, accuracyMeters?: number): Promise<RoadContext> {
    const retrievedAt = new Date().toISOString();

    // Ambiguity safety check: if accuracy circle is too wide (e.g. >150m), do NOT guess
    if (typeof accuracyMeters === 'number' && accuracyMeters > 150) {
      return {
        roadClassification: 'unknown',
        classificationEvidence: `GPS accuracy circle (±${Math.round(accuracyMeters)}m) covers multiple plausible roadway alignments.`,
        dataSource: 'RoadSense Accuracy Safety Gate',
        retrievedAt,
        confidence: 'unknown',
        limitations: [
          'Location uncertainty is too high to uniquely assign a single road classification.',
          'Defaulted to unknown classification to prevent misattribution.',
        ],
      };
    }

    // 1. Try online OpenStreetMap reverse-geocoder if coordinates look standard
    try {
      const osmContext = await this.queryOpenStreetMap(latitude, longitude);
      if (osmContext) {
        return osmContext;
      }
    } catch {
      // Degrade gracefully to local registry
    }

    // 2. Fast-path local corridor lookup (guarantees offline functionality & test predictability)
    const localMatch = this.matchLocalCorridor(latitude, longitude);
    if (localMatch) {
      return {
        roadName: localMatch.name,
        roadClassification: localMatch.classification,
        classificationEvidence: `Coordinates match verified municipal corridor: ${localMatch.name}`,
        nearbyLandmark: localMatch.landmark,
        isDivided: localMatch.isDivided,
        hasServiceRoad: localMatch.hasServiceRoad,
        isNarrowLane: localMatch.isNarrowLane,
        hasPedestrianInfrastructure: localMatch.hasPedestrianInfrastructure,
        connectsToMajorRoute: localMatch.classification === 'major_arterial' || localMatch.classification === 'highway_expressway',
        dataSource: 'RoadSense Mohali Corridor Registry (v1.0)',
        sourceUrl: 'https://mcmohali.punjab.gov.in',
        retrievedAt,
        confidence: 'high',
        limitations: [
          'Corridor matched from local spatial alignment.',
          'Does not represent legal road boundary or official ownership.',
        ],
      };
    }

    // 3. Graceful fallback when no data source can classify the road
    return {
      roadClassification: 'unknown',
      classificationEvidence: 'No verified road-classification record available at these coordinates.',
      dataSource: 'RoadSense Fallback Provider',
      retrievedAt,
      confidence: 'unknown',
      limitations: [
        'External map provider unavailable or road not registered.',
        'Neutral civic wording generated.',
      ],
    };
  }

  private async queryOpenStreetMap(latitude: number, longitude: number): Promise<RoadContext | null> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latitude}&lon=${longitude}&zoom=18&addressdetails=1`;
      const response = await fetch(url, {
        signal: controller.signal,
        headers: {
          'User-Agent': 'RoadSense-Civic-Engine/1.0 (Mohali Civic Grievance System)',
          Accept: 'application/json',
        },
      });

      if (!response.ok) return null;

      const data = (await response.json()) as any;
      if (!data || !data.address) return null;

      const retrievedAt = new Date().toISOString();
      const addr = data.address;
      const roadName = addr.road || addr.street || addr.highway || addr.pedestrian || undefined;
      const landmark = addr.suburb || addr.neighbourhood || addr.city_district || addr.quarter;
      const osmType = String(data.type || data.category || '').toLowerCase();

      const classification = this.mapOsmTypeToClassification(osmType);

      return {
        roadName,
        roadClassification: classification,
        classificationEvidence: `OSM highway type '${osmType}' at ${latitude.toFixed(6)}, ${longitude.toFixed(6)}`,
        nearbyLandmark: landmark,
        isDivided: osmType.includes('motorway') || osmType.includes('trunk'),
        hasServiceRoad: osmType.includes('service') || osmType.includes('link'),
        isNarrowLane: osmType === 'track' || osmType === 'path' || osmType === 'alley' || osmType === 'footway',
        hasPedestrianInfrastructure: Boolean(addr.pedestrian || osmType === 'footway' || osmType === 'living_street'),
        connectsToMajorRoute: classification === 'major_arterial' || classification === 'highway_expressway',
        dataSource: 'OpenStreetMap Nominatim Reverse Geocoder (ODbL)',
        sourceUrl: 'https://www.openstreetmap.org',
        retrievedAt,
        confidence: classification !== 'unknown' ? 'medium' : 'low',
        limitations: [
          'Crowdsourced OpenStreetMap data subject to mapping variance.',
          'Does not prove governmental jurisdiction or road ownership.',
        ],
      };
    } finally {
      clearTimeout(timer);
    }
  }

  private mapOsmTypeToClassification(osmType: string): RoadClassification {
    if (['motorway', 'motorway_link', 'trunk', 'trunk_link'].includes(osmType)) {
      return 'highway_expressway';
    }
    if (['primary', 'primary_link'].includes(osmType)) {
      return 'major_arterial';
    }
    if (['secondary', 'secondary_link', 'tertiary', 'tertiary_link'].includes(osmType)) {
      return 'collector_secondary';
    }
    if (['residential', 'living_street'].includes(osmType)) {
      return 'residential_local';
    }
    if (['service'].includes(osmType)) {
      return 'service_road';
    }
    if (['track', 'path', 'alley', 'footway'].includes(osmType)) {
      return 'narrow_lane';
    }
    if (['unclassified'].includes(osmType)) {
      return 'unclassified';
    }
    return 'unknown';
  }

  private matchLocalCorridor(lat: number, lon: number): KnownRoadCorridor | null {
    const matches = MOHALI_KNOWN_CORRIDORS.filter(
      (c) =>
        lat >= c.bounds.latMin &&
        lat <= c.bounds.latMax &&
        lon >= c.bounds.lonMin &&
        lon <= c.bounds.lonMax
    );

    // If multiple distinct corridors overlap ambiguously, do not guess (fail to null)
    if (matches.length === 1) {
      return matches[0];
    }
    return null;
  }
}
