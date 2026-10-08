/**
 * Duplicate Detection Service.
 *
 * Implements deterministic and explainable duplicate detection:
 * A report is a POSSIBLE DUPLICATE when:
 * 1. Another report exists within 30 metres (via MongoDB 2dsphere / GeoJSON).
 * 2. The damage type matches.
 * 3. The existing report was created within the previous 30 days.
 * 4. The existing report is not closed (e.g. status !== 'reference_recorded').
 * 5. The existing report is not cancelled (status !== 'cancelled').
 *
 * CRITICAL INVARIANTS:
 * - Terminology: ALWAYS "Possible duplicate" or "Potential duplicate", NEVER "Confirmed duplicate".
 * - Visual/embedding AI is NOT used; detection is purely geospatial and rule-based.
 * - Duplicate detection does NOT modify the AI analysis or routing result.
 */

import type { DuplicateCheckResult, DamageType } from '@roadsense/shared';
import { ReportModel, IReportDocument } from '../models/Report.js';
import { isDBConnected } from '../db/connection.js';

export const DUPLICATE_MAX_DISTANCE_METERS = 30;
export const DUPLICATE_TIME_WINDOW_DAYS = 30;

/**
 * Calculate the great-circle distance between two points in metres using the Haversine formula.
 */
export function haversineDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371000; // Earth radius in metres
  const toRad = (deg: number) => (deg * Math.PI) / 180;

  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export interface CandidateReport {
  reportId: string;
  latitude: number;
  longitude: number;
  damageType: string | null;
  status: string;
  createdAt: Date;
}

/**
 * Pure evaluation function for duplicate rule matching.
 * Useful for in-memory unit testing and verification.
 */
export function evaluateDuplicateCandidate(
  target: {
    latitude: number;
    longitude: number;
    damageType: string;
    now?: Date;
  },
  candidate: CandidateReport
): { isMatch: boolean; distanceMeters: number } {
  const now = target.now || new Date();
  const windowStart = new Date(now.getTime() - DUPLICATE_TIME_WINDOW_DAYS * 24 * 60 * 60 * 1000);

  // 1. Status check: not cancelled, not closed
  if (candidate.status === 'cancelled' || candidate.status === 'reference_recorded') {
    return { isMatch: false, distanceMeters: Infinity };
  }

  // 2. Damage type check
  if (!candidate.damageType || candidate.damageType !== target.damageType) {
    return { isMatch: false, distanceMeters: Infinity };
  }

  // 3. Time window check (created within past 30 days)
  if (candidate.createdAt < windowStart || candidate.createdAt > now) {
    return { isMatch: false, distanceMeters: Infinity };
  }

  // 4. Distance check
  const dist = haversineDistanceMeters(
    target.latitude,
    target.longitude,
    candidate.latitude,
    candidate.longitude
  );

  if (dist <= DUPLICATE_MAX_DISTANCE_METERS) {
    return { isMatch: true, distanceMeters: Math.round(dist * 10) / 10 };
  }

  return { isMatch: false, distanceMeters: Math.round(dist * 10) / 10 };
}

export interface DuplicateDetectionProvider {
  checkDuplicate(
    latitude: number | null | undefined,
    longitude: number | null | undefined,
    damageType: DamageType | null | undefined,
    excludeReportId?: string
  ): Promise<DuplicateCheckResult>;
}

export class MongoDuplicateDetectionService implements DuplicateDetectionProvider {
  async checkDuplicate(
    latitude: number | null | undefined,
    longitude: number | null | undefined,
    damageType: DamageType | null | undefined,
    excludeReportId?: string
  ): Promise<DuplicateCheckResult> {
    // Fail safe / skip if coordinates or damage type are absent
    if (
      latitude == null ||
      longitude == null ||
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude) ||
      !damageType
    ) {
      return {
        isPossibleDuplicate: false,
        matchedReportId: null,
        distanceMeters: null,
        reason: 'Duplicate check skipped: location or damage type was not present.',
      };
    }

    const thirtyDaysAgo = new Date(
      Date.now() - DUPLICATE_TIME_WINDOW_DAYS * 24 * 60 * 60 * 1000
    );

    if (!isDBConnected()) {
      return {
        isPossibleDuplicate: false,
        matchedReportId: null,
        distanceMeters: null,
        reason: 'Duplicate check could not query database. Proceeding without duplicate matching.',
      };
    }

    try {
      // Find candidate reports using 2dsphere proximity within 30 metres
      const query: Record<string, unknown> = {
        location: {
          $near: {
            $geometry: {
              type: 'Point',
              coordinates: [longitude, latitude], // GeoJSON order: [lon, lat]
            },
            $maxDistance: DUPLICATE_MAX_DISTANCE_METERS,
          },
        },
        'ai.damageType': damageType,
        createdAt: { $gte: thirtyDaysAgo },
        status: { $nin: ['cancelled', 'reference_recorded'] },
      };

      if (excludeReportId) {
        query.reportId = { $ne: excludeReportId };
      }

      const candidate = await ReportModel.findOne(query).lean().exec() as IReportDocument | null;

      if (candidate && candidate.location?.coordinates) {
        const [candLon, candLat] = candidate.location.coordinates;
        const dist = haversineDistanceMeters(latitude, longitude, candLat, candLon);
        const distanceRounded = Math.round(dist * 10) / 10;

        return {
          isPossibleDuplicate: true,
          matchedReportId: candidate.reportId,
          distanceMeters: distanceRounded,
          reason: `A recent report with the same damage type (${damageType}) exists within 30 metres.`,
        };
      }

      return {
        isPossibleDuplicate: false,
        matchedReportId: null,
        distanceMeters: null,
        reason: 'No recent nearby report with the same damage type was found.',
      };
    } catch (err: unknown) {
      // If MongoDB is offline or query fails, fail-closed / return safe non-duplicate result with log
      console.warn('[RoadSense DuplicateCheck] Proximity query bypassed or failed:', (err as Error)?.message);
      return {
        isPossibleDuplicate: false,
        matchedReportId: null,
        distanceMeters: null,
        reason: 'Duplicate check could not query database. Proceeding without duplicate matching.',
      };
    }
  }
}

let activeDuplicateProvider: DuplicateDetectionProvider = new MongoDuplicateDetectionService();

export function getDuplicateDetectionProvider(): DuplicateDetectionProvider {
  return activeDuplicateProvider;
}

export function setDuplicateDetectionProvider(provider: DuplicateDetectionProvider): void {
  activeDuplicateProvider = provider;
}
