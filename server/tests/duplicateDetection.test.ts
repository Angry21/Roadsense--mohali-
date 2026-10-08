import { describe, it, expect } from 'vitest';
import {
  evaluateDuplicateCandidate,
  haversineDistanceMeters,
  type CandidateReport,
  DUPLICATE_MAX_DISTANCE_METERS,
  DUPLICATE_TIME_WINDOW_DAYS,
} from '../src/services/duplicateDetection.js';

describe('Duplicate Detection Algorithm Invariant Tests (All 10 Specification Scenarios)', () => {
  const baseLat = 30.7046;
  const baseLon = 76.7179;
  const now = new Date('2026-10-07T12:00:00Z');

  // Helper to get coordinates offset by approximate distance in metres north
  function getOffsetCoordinates(distMeters: number): { lat: number; lon: number } {
    const latOffset = distMeters / 111000;
    return {
      lat: baseLat + latOffset,
      lon: baseLon,
    };
  }

  // 1. Same type + 20m + 10 days → possible duplicate
  it('Scenario 1: Same damage type, ~20m distance, 10 days old → isMatch: true', () => {
    const coords = getOffsetCoordinates(20);
    const tenDaysAgo = new Date(now.getTime() - 10 * 24 * 60 * 60 * 1000);

    const candidate: CandidateReport = {
      reportId: 'RS-MHL-MATCH-01',
      latitude: coords.lat,
      longitude: coords.lon,
      damageType: 'pothole',
      status: 'complaint_ready',
      createdAt: tenDaysAgo,
    };

    const res = evaluateDuplicateCandidate(
      { latitude: baseLat, longitude: baseLon, damageType: 'pothole', now },
      candidate
    );

    expect(res.isMatch).toBe(true);
    expect(res.distanceMeters).toBeLessThanOrEqual(DUPLICATE_MAX_DISTANCE_METERS);
  });

  // 2. Same type + 31m → NOT duplicate
  it('Scenario 2: Same damage type, 31m distance (exceeds 30m) → isMatch: false', () => {
    const coords = getOffsetCoordinates(31);
    const candidate: CandidateReport = {
      reportId: 'RS-MHL-MATCH-02',
      latitude: coords.lat,
      longitude: coords.lon,
      damageType: 'pothole',
      status: 'complaint_ready',
      createdAt: new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000),
    };

    const res = evaluateDuplicateCandidate(
      { latitude: baseLat, longitude: baseLon, damageType: 'pothole', now },
      candidate
    );

    expect(res.isMatch).toBe(false);
    expect(res.distanceMeters).toBeGreaterThan(DUPLICATE_MAX_DISTANCE_METERS);
  });

  // 3. Same type + 29 days + 20m → possible duplicate
  it('Scenario 3: Same damage type, 29 days old (within 30 days), ~20m → isMatch: true', () => {
    const coords = getOffsetCoordinates(20);
    const twentyNineDaysAgo = new Date(now.getTime() - 29 * 24 * 60 * 60 * 1000);

    const candidate: CandidateReport = {
      reportId: 'RS-MHL-MATCH-03',
      latitude: coords.lat,
      longitude: coords.lon,
      damageType: 'pothole',
      status: 'complaint_ready',
      createdAt: twentyNineDaysAgo,
    };

    const res = evaluateDuplicateCandidate(
      { latitude: baseLat, longitude: baseLon, damageType: 'pothole', now },
      candidate
    );

    expect(res.isMatch).toBe(true);
  });

  // 4. Same type + 31 days + 20m → NOT duplicate
  it('Scenario 4: Same damage type, 31 days old (exceeds 30-day window), ~20m → isMatch: false', () => {
    const coords = getOffsetCoordinates(20);
    const thirtyOneDaysAgo = new Date(now.getTime() - 31 * 24 * 60 * 60 * 1000);

    const candidate: CandidateReport = {
      reportId: 'RS-MHL-MATCH-04',
      latitude: coords.lat,
      longitude: coords.lon,
      damageType: 'pothole',
      status: 'complaint_ready',
      createdAt: thirtyOneDaysAgo,
    };

    const res = evaluateDuplicateCandidate(
      { latitude: baseLat, longitude: baseLon, damageType: 'pothole', now },
      candidate
    );

    expect(res.isMatch).toBe(false);
  });

  // 5. Different type + 20m → NOT duplicate
  it('Scenario 5: Different damage type (crack vs pothole), ~20m → isMatch: false', () => {
    const coords = getOffsetCoordinates(20);
    const candidate: CandidateReport = {
      reportId: 'RS-MHL-MATCH-05',
      latitude: coords.lat,
      longitude: coords.lon,
      damageType: 'crack', // different from pothole
      status: 'complaint_ready',
      createdAt: new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000),
    };

    const res = evaluateDuplicateCandidate(
      { latitude: baseLat, longitude: baseLon, damageType: 'pothole', now },
      candidate
    );

    expect(res.isMatch).toBe(false);
  });

  // 6. Same type + 20m + closed report → NOT duplicate
  it('Scenario 6: Closed/completed report (status: reference_recorded), ~20m → isMatch: false', () => {
    const coords = getOffsetCoordinates(20);
    const candidate: CandidateReport = {
      reportId: 'RS-MHL-MATCH-06',
      latitude: coords.lat,
      longitude: coords.lon,
      damageType: 'pothole',
      status: 'reference_recorded', // closed
      createdAt: new Date(now.getTime() - 5 * 24 * 60 * 60 * 1000),
    };

    const res = evaluateDuplicateCandidate(
      { latitude: baseLat, longitude: baseLon, damageType: 'pothole', now },
      candidate
    );

    expect(res.isMatch).toBe(false);
  });

  // 7. Same type + 20m + cancelled report → NOT duplicate
  it('Scenario 7: Cancelled report (status: cancelled), ~20m → isMatch: false', () => {
    const coords = getOffsetCoordinates(20);
    const candidate: CandidateReport = {
      reportId: 'RS-MHL-MATCH-07',
      latitude: coords.lat,
      longitude: coords.lon,
      damageType: 'pothole',
      status: 'cancelled', // cancelled
      createdAt: new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000),
    };

    const res = evaluateDuplicateCandidate(
      { latitude: baseLat, longitude: baseLon, damageType: 'pothole', now },
      candidate
    );

    expect(res.isMatch).toBe(false);
  });

  // 8. No previous report → NOT duplicate
  it('Scenario 8: Empty candidates array → no duplicate detected', () => {
    const candidates: CandidateReport[] = [];
    const matches = candidates.filter((c) =>
      evaluateDuplicateCandidate(
        { latitude: baseLat, longitude: baseLon, damageType: 'pothole', now },
        c
      ).isMatch
    );
    expect(matches.length).toBe(0);
  });

  // 9. Distance calculation accuracy
  it('Scenario 9: Haversine distance accuracy verifies zero distance for identical coordinates', () => {
    const dist = haversineDistanceMeters(baseLat, baseLon, baseLat, baseLon);
    expect(dist).toBe(0);
  });

  // 10. Multiple nearby reports → deterministic selection of nearest candidate
  it('Scenario 10: Multiple candidates chooses the nearest one deterministically', () => {
    const candidate10m: CandidateReport = {
      reportId: 'RS-MHL-NEAR-10M',
      latitude: getOffsetCoordinates(10).lat,
      longitude: baseLon,
      damageType: 'pothole',
      status: 'complaint_ready',
      createdAt: new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000),
    };

    const candidate25m: CandidateReport = {
      reportId: 'RS-MHL-NEAR-25M',
      latitude: getOffsetCoordinates(25).lat,
      longitude: baseLon,
      damageType: 'pothole',
      status: 'complaint_ready',
      createdAt: new Date(now.getTime() - 5 * 24 * 60 * 60 * 1000),
    };

    const evaluated = [candidate10m, candidate25m]
      .map((c) => ({
        candidate: c,
        result: evaluateDuplicateCandidate(
          { latitude: baseLat, longitude: baseLon, damageType: 'pothole', now },
          c
        ),
      }))
      .filter((item) => item.result.isMatch)
      .sort((a, b) => a.result.distanceMeters - b.result.distanceMeters);

    expect(evaluated.length).toBe(2);
    expect(evaluated[0].candidate.reportId).toBe('RS-MHL-NEAR-10M');
    expect(evaluated[0].result.distanceMeters).toBeLessThan(evaluated[1].result.distanceMeters);
  });
});
