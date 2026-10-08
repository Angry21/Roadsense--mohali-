import { describe, it, expect } from 'vitest';
import { validateLocation } from './locationValidation';

describe('Location Validation', () => {
  it('accepts valid coordinates with positive accuracy', () => {
    const result = validateLocation({
      latitude: 30.7046,
      longitude: 76.7179,
      accuracyMeters: 12,
      capturedAt: '2026-10-07T10:00:00.000Z',
    });

    expect(result.valid).toBe(true);
    if (result.valid) {
      expect(result.location.latitude).toBe(30.7046);
      expect(result.location.longitude).toBe(76.7179);
      expect(result.location.accuracyMeters).toBe(12);
      expect(result.location.capturedAt).toBe('2026-10-07T10:00:00.000Z');
    }
  });

  it('accepts boundary coordinate values: lat 90, lon 180, accuracy 0', () => {
    const result = validateLocation({
      latitude: 90,
      longitude: 180,
      accuracyMeters: 0,
    });
    expect(result.valid).toBe(true);
  });

  it('accepts boundary coordinate values: lat -90, lon -180', () => {
    const result = validateLocation({
      latitude: -90,
      longitude: -180,
      accuracyMeters: 5,
    });
    expect(result.valid).toBe(true);
  });

  it('rejects latitude greater than 90', () => {
    const result = validateLocation({
      latitude: 90.0001,
      longitude: 76.7179,
      accuracyMeters: 10,
    });
    expect(result.valid).toBe(false);
    if (!result.valid) {
      expect(result.code).toBe('GPS_INVALID');
      expect(result.message).toContain('Latitude must be between -90 and 90');
    }
  });

  it('rejects latitude less than -90', () => {
    const result = validateLocation({
      latitude: -90.5,
      longitude: 76.7179,
      accuracyMeters: 10,
    });
    expect(result.valid).toBe(false);
    if (!result.valid) {
      expect(result.code).toBe('GPS_INVALID');
    }
  });

  it('rejects longitude greater than 180', () => {
    const result = validateLocation({
      latitude: 30.7,
      longitude: 180.1,
      accuracyMeters: 10,
    });
    expect(result.valid).toBe(false);
    if (!result.valid) {
      expect(result.code).toBe('GPS_INVALID');
      expect(result.message).toContain('Longitude must be between -180 and 180');
    }
  });

  it('rejects longitude less than -180', () => {
    const result = validateLocation({
      latitude: 30.7,
      longitude: -181,
      accuracyMeters: 10,
    });
    expect(result.valid).toBe(false);
    if (!result.valid) {
      expect(result.code).toBe('GPS_INVALID');
    }
  });

  it('rejects negative accuracy', () => {
    const result = validateLocation({
      latitude: 30.7046,
      longitude: 76.7179,
      accuracyMeters: -1,
    });
    expect(result.valid).toBe(false);
    if (!result.valid) {
      expect(result.code).toBe('GPS_INVALID');
      expect(result.message).toContain('Accuracy must not be negative');
    }
  });

  it('rejects non-numeric coordinates or NaN', () => {
    const res1 = validateLocation({
      latitude: '30.7' as unknown as number,
      longitude: 76.7,
      accuracyMeters: 5,
    });
    expect(res1.valid).toBe(false);

    const res2 = validateLocation({
      latitude: NaN,
      longitude: 76.7,
      accuracyMeters: 5,
    });
    expect(res2.valid).toBe(false);
  });
});
