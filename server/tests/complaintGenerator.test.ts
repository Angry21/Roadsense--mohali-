import { describe, it, expect } from 'vitest';
import {
  generateComplaintDraft,
  formatDamageType,
  formatSeverity,
} from '@roadsense/shared';

describe('Complaint Draft Generator (Civic Engine)', () => {
  it('formats damage types and severities into clean title case', () => {
    expect(formatDamageType('pothole')).toBe('Pothole');
    expect(formatDamageType('surface_breakup')).toBe('Surface Breakup');
    expect(formatDamageType('rut_or_depression')).toBe('Rut / Depression');
    expect(formatDamageType('failed_patch')).toBe('Failed Road Patch');
    expect(formatDamageType('crack')).toBe('Road Surface Cracking');
    expect(formatDamageType('other')).toBe('Road Surface Defect');
    expect(formatDamageType(null)).toBe('Road Surface Defect');

    expect(formatSeverity('low')).toBe('Low');
    expect(formatSeverity('medium')).toBe('Medium');
    expect(formatSeverity('high')).toBe('High');
    expect(formatSeverity(null)).toBe('Unspecified');
  });

  it('generates deterministic natural civic draft for routed report with GPS coordinates', () => {
    const draft = generateComplaintDraft({
      damageType: 'pothole',
      severity: 'high',
      description: 'Severe pothole approximately 15cm deep posing danger to motorists.',
      detectionCount: 1,
      location: {
        latitude: 30.7046,
        longitude: 76.7179,
        accuracyMeters: 8,
        capturedAt: '2026-10-07T10:00:00.000Z',
      },
      routing: {
        status: 'routed',
        route: {
          authorityId: 'mc-mohali',
          authorityName: 'Municipal Corporation SAS Nagar (Mohali)',
          jurisdictionType: 'municipal_corporation',
          confidence: 'high',
          channel: {
            type: 'portal',
            label: 'MC Mohali Citizen Grievance Portal',
            url: 'https://mcmohali.punjab.gov.in/grievance',
          },
        },
        source: {
          sourceId: 'src-mc-mohali-official-portal',
          sourceUrl: 'https://mcmohali.punjab.gov.in',
          registryVersion: '1.0.0',
          verifiedAt: '2026-03-01',
        },
        limitations: ['Does not prove road ownership.'],
        reason: 'Within municipal boundary.',
      },
      reportId: 'RS-MHL-2026-TEST01',
    });

    // Canonical Subject includes Damage Type and Report ID
    expect(draft.subject).toBe('Road Damage Complaint – Pothole – RS-MHL-2026-TEST01');
    expect(draft.body).toContain('Municipal Corporation SAS Nagar (Mohali)');
    expect(draft.body).toContain('RS-MHL-2026-TEST01');
    expect(draft.body).toContain('30.704600° N');
    expect(draft.body).toContain('76.717900° E');
    expect(draft.templateVersion).toBe('1.0.0');
    expect(draft.isEdited).toBe(false);

    // Section 1 & 20: No robotic AI engine mentions in citizen-facing complaint
    expect(draft.body).not.toMatch(/yolov8/i);
    expect(draft.body).not.toMatch(/ai model/i);

    // Section 21: Never display unverified or hardcoded accuracy estimates
    expect(draft.body).not.toContain('Estimated Accuracy:');

    // CRITICAL: Must not make absolute ownership claims
    expect(draft.body).not.toMatch(/owns this road/i);
    expect(draft.body).not.toMatch(/guaranteed liable/i);
  });

  it('generates natural plural phrasing when multiple potholes are detected', () => {
    const draft = generateComplaintDraft({
      damageType: 'pothole',
      detectionCount: 3,
      reportId: 'RS-MHL-2026-MULTI01',
      location: {
        latitude: 30.7046,
        longitude: 76.7179,
      },
    });

    expect(draft.subject).toBe('Road Damage Complaint – Potholes – RS-MHL-2026-MULTI01');
    expect(draft.body).toContain('multiple visible potholes and deterioration of the road surface');
    expect(draft.body).not.toMatch(/yolov8/i);
  });

  it('generates neutral grievance draft for unrouted / missing GPS report', () => {
    const draft = generateComplaintDraft({
      damageType: 'surface_breakup',
      severity: 'medium',
      location: null,
      routing: {
        status: 'unrouted',
        reason: 'Location outside municipal boundary.',
      },
    });

    expect(draft.subject).toBe('Road Damage Complaint – Surface Breakup');
    expect(draft.body).toContain('Coordinates: Not available (captured without GPS)');
    expect(draft.templateVersion).toBe('1.0.0');
  });

  it('includes optional locationNote naturally when provided in input', () => {
    const draft = generateComplaintDraft({
      damageType: 'crack',
      severity: 'low',
      location: {
        latitude: 30.7046,
        longitude: 76.7179,
      },
      locationNote: 'Near Phase 3B2 market entry gate.',
    });

    expect(draft.locationNote).toBe('Near Phase 3B2 market entry gate.');
    expect(draft.body).toContain('Near Phase 3B2 market entry gate.');
    expect(draft.body).toContain('30.704600° N');
  });
});
