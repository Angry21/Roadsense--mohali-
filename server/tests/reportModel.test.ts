import { describe, it, expect } from 'vitest';
import { ReportModel } from '../src/models/Report.js';

describe('Report Mongoose Model & Schema Invariants', () => {
  const validReportData = {
    reportId: 'RS-MHL-ABC123-DEF456',
    installationId: 'inst-test-device-uuid',
    status: 'complaint_ready' as const,
    image: {
      fileName: 'road_photo.jpg',
      mimeType: 'image/jpeg' as const,
      sizeBytes: 102400,
      width: 1920,
      height: 1080,
    },
    location: {
      type: 'Point' as const,
      coordinates: [76.7179, 30.7046], // [longitude, latitude]
    },
    locationAccuracyMeters: 12,
    locationCapturedAt: new Date(),
    ai: {
      imageQuality: 'acceptable' as const,
      assessment: 'damaged' as const,
      damageType: 'pothole' as const,
      severity: 'high' as const,
      description: 'Deep cavity in asphalt.',
      reason: 'Broken pavement edges.',
      provider: 'mock-ai-provider',
      model: 'mock-vision-v1',
      schemaVersion: '1.0',
      promptVersion: '1.0',
    },
    routing: {
      status: 'routed' as const,
      authorityId: 'mc-mohali-general',
      authorityName: 'Municipal Corporation SAS Nagar (Mohali)',
      reason: 'Inside supported area.',
      limitations: ['This route does not prove exact road ownership.'],
    },
    duplicate: {
      isPossibleDuplicate: false,
      matchedReportId: null,
      distanceMeters: null,
      reason: 'No recent nearby report found.',
    },
  };

  it('validates a correct report document without errors', () => {
    const doc = new ReportModel(validReportData);
    const err = doc.validateSync();
    expect(err).toBeUndefined();
  });

  describe('GeoJSON Coordinate Invariants', () => {
    it('accepts valid [longitude, latitude] coordinates', () => {
      const doc = new ReportModel({
        ...validReportData,
        location: {
          type: 'Point',
          coordinates: [76.7179, 30.7046], // [lon, lat]
        },
      });
      expect(doc.validateSync()).toBeUndefined();
    });

    it('rejects coordinates with latitude > 90', () => {
      const doc = new ReportModel({
        ...validReportData,
        location: {
          type: 'Point',
          coordinates: [76.7179, 95.0], // invalid lat
        },
      });
      const err = doc.validateSync();
      expect(err).toBeDefined();
      expect(err?.errors['location.coordinates']).toBeDefined();
    });

    it('rejects coordinates with longitude > 180', () => {
      const doc = new ReportModel({
        ...validReportData,
        location: {
          type: 'Point',
          coordinates: [185.0, 30.7046], // invalid lon
        },
      });
      const err = doc.validateSync();
      expect(err).toBeDefined();
      expect(err?.errors['location.coordinates']).toBeDefined();
    });

    it('rejects malformed coordinate arrays (not exactly 2 numbers)', () => {
      const doc = new ReportModel({
        ...validReportData,
        location: {
          type: 'Point',
          coordinates: [76.7179], // only 1 element
        },
      });
      const err = doc.validateSync();
      expect(err).toBeDefined();
    });
  });

  describe('Report ID Format Invariant', () => {
    it('accepts RS-MHL-<id> format', () => {
      const doc = new ReportModel({
        ...validReportData,
        reportId: 'RS-MHL-M3N7K-0192AB',
      });
      expect(doc.validateSync()).toBeUndefined();
    });

    it('rejects reportId without RS-MHL- prefix', () => {
      const doc = new ReportModel({
        ...validReportData,
        reportId: 'INVALID-PREFIX-123',
      });
      const err = doc.validateSync();
      expect(err?.errors['reportId']).toBeDefined();
    });
  });

  describe('Lifecycle Status Validation', () => {
    it('rejects invalid/hallucinated lifecycle states', () => {
      const doc = new ReportModel({
        ...validReportData,
        status: 'hallucinated_government_state' as any,
      });
      const err = doc.validateSync();
      expect(err?.errors['status']).toBeDefined();
    });
  });

  describe('Index Definitions', () => {
    it('defines 2dsphere index on location field', () => {
      const indexes = ReportModel.schema.indexes();
      const has2dsphere = indexes.some(
        ([fields]) => fields['location'] === '2dsphere'
      );
      expect(has2dsphere).toBe(true);
    });

    it('defines unique index on reportId', () => {
      const indexes = ReportModel.schema.indexes();
      const hasUniqueReportId = indexes.some(
        ([fields, options]) => fields['reportId'] === 1 && options?.unique === true
      );
      expect(hasUniqueReportId).toBe(true);
    });
  });
});
