/**
 * Road Context Service.
 *
 * Implements:
 * - Coordinates validation and Mohali service-area bounding verification
 * - Provider orchestration with fail-closed ambiguity handling
 * - Clean provenance, limitation tagging, and classification evaluation
 */

import { isWithinMohaliServiceArea } from '@roadsense/shared';
import type { RoadContext, RoadContextProvider } from './civicIntelligenceTypes.js';
import { CompositeRoadContextProvider } from './roadContextProvider.js';

export class RoadContextService {
  private provider: RoadContextProvider;

  constructor(provider?: RoadContextProvider) {
    this.provider = provider || new CompositeRoadContextProvider();
  }

  async getRoadContext(
    latitude?: number | null,
    longitude?: number | null,
    accuracyMeters?: number | null
  ): Promise<RoadContext> {
    const retrievedAt = new Date().toISOString();

    // 1. Missing or non-numeric coordinates -> unknown context
    if (
      typeof latitude !== 'number' ||
      typeof longitude !== 'number' ||
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude)
    ) {
      return {
        roadClassification: 'unknown',
        classificationEvidence: 'No GPS coordinates attached to report.',
        dataSource: 'RoadSense Local Provenance',
        retrievedAt,
        confidence: 'unknown',
        limitations: [
          'Report was captured without GPS coordinates.',
          'Road classification and context cannot be determined.',
        ],
      };
    }

    // 2. Service area boundary check
    const isInsideMohali = isWithinMohaliServiceArea(latitude, longitude);
    if (!isInsideMohali) {
      return {
        roadClassification: 'unknown',
        classificationEvidence: `Coordinates (${latitude.toFixed(4)}, ${longitude.toFixed(4)}) lie outside supported SAS Nagar service area.`,
        dataSource: 'RoadSense Service Boundary Gate',
        retrievedAt,
        confidence: 'unknown',
        limitations: [
          'Location is outside primary municipal coverage area.',
          'Road context not resolved.',
        ],
      };
    }

    // 3. Delegate to provider
    try {
      const context = await this.provider.resolve(
        latitude,
        longitude,
        typeof accuracyMeters === 'number' ? accuracyMeters : undefined
      );
      return context;
    } catch {
      return {
        roadClassification: 'unknown',
        classificationEvidence: 'Provider encountered error during context lookup.',
        dataSource: 'RoadSense Fallback Gate',
        retrievedAt,
        confidence: 'unknown',
        limitations: [
          'External road-data service unreachable.',
          'Defaulted to neutral unknown classification.',
        ],
      };
    }
  }
}
