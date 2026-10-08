/**
 * Location Validation Utility.
 *
 * INVARIANTS:
 * - Latitude must be in [-90, 90].
 * - Longitude must be in [-180, 180].
 * - Accuracy must not be negative (>= 0).
 * - Never fabricate default Mohali coordinates.
 * - Never use IP geolocation as a silent fallback.
 */

import type { LocationEvidence, LocationSource } from '@roadsense/shared';

export type LocationValidationSuccess = {
  valid: true;
  location: LocationEvidence;
};

export type LocationValidationFailure = {
  valid: false;
  code: 'GPS_INVALID';
  message: string;
};

export type LocationValidationResult = LocationValidationSuccess | LocationValidationFailure;

export function validateLocation(input: {
  latitude: unknown;
  longitude: unknown;
  accuracyMeters: unknown;
  capturedAt?: string;
  source?: LocationSource;
  altitudeMeters?: number;
}): LocationValidationResult {
  const { latitude, longitude, accuracyMeters, capturedAt, source = 'browser', altitudeMeters } = input;

  // Check types and NaN
  if (
    typeof latitude !== 'number' ||
    Number.isNaN(latitude) ||
    typeof longitude !== 'number' ||
    Number.isNaN(longitude) ||
    typeof accuracyMeters !== 'number' ||
    Number.isNaN(accuracyMeters)
  ) {
    return {
      valid: false,
      code: 'GPS_INVALID',
      message: 'We could not validate the location. Coordinates must be valid numbers.',
    };
  }

  // Range checks
  if (latitude < -90 || latitude > 90) {
    return {
      valid: false,
      code: 'GPS_INVALID',
      message: 'We could not validate the location. Latitude must be between -90 and 90.',
    };
  }

  if (longitude < -180 || longitude > 180) {
    return {
      valid: false,
      code: 'GPS_INVALID',
      message: 'We could not validate the location. Longitude must be between -180 and 180.',
    };
  }

  if (accuracyMeters < 0) {
    return {
      valid: false,
      code: 'GPS_INVALID',
      message: 'We could not validate the location. Accuracy must not be negative.',
    };
  }

  return {
    valid: true,
    location: {
      latitude,
      longitude,
      accuracyMeters,
      capturedAt: capturedAt || new Date().toISOString(),
      source,
      altitudeMeters,
    },
  };
}
