import { describe, it, expect } from 'vitest';
import {
  generateComplaintDraft,
  formatDamageType,
  formatSeverity,
  COMPLAINT_FORMATS,
  getDynamicAuthorityResponse,
  AUTHORITY_RESPONSE_TEMPLATES,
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

  // ─── Dynamic Multi-Format & Formal Claims Tests ─────────────────────────────
  it('generates urgent_safety format containing commuter safety, two-wheeler risk, and prayer for relief', () => {
    const draft = generateComplaintDraft({
      reportId: 'RS-MHL-2026-URGENT01',
      damageType: 'pothole',
      detectionCount: 2,
      location: { latitude: 30.7046, longitude: 76.7179 },
      format: 'urgent_safety',
    });

    expect(draft.subject).toBe('Road Damage Complaint – Potholes – RS-MHL-2026-URGENT01');
    expect(draft.body).toContain('Safety Impact Claims:');
    expect(draft.body).toContain('Two-Wheeler Hazard');
    expect(draft.body).toContain('Commuter Collision Risk');
    expect(draft.body).toContain('Relief Requested:');
    expect(draft.body).toContain('RS-MHL-2026-URGENT01');
    expect(draft.body).not.toMatch(/yolov8/i);
    expect(draft.format).toBe('urgent_safety');
  });

  it('generates formal_petition format containing administrative claims and engineering work order prayer', () => {
    const draft = generateComplaintDraft({
      reportId: 'RS-MHL-2026-PETITION01',
      damageType: 'surface_breakup',
      location: { latitude: 30.7046, longitude: 76.7179 },
      format: 'formal_petition',
    });

    expect(draft.subject).toBe('Road Damage Complaint – Surface Breakup – RS-MHL-2026-PETITION01');
    expect(draft.body).toContain('FORMAL CIVIC PETITION FOR ROAD SURFACE REPAIR');
    expect(draft.body).toContain('Administrative Claims & Grievance Particulars:');
    expect(draft.body).toContain('Preservation of Public Asset');
    expect(draft.body).toContain('Prayer / Request for Administrative Action:');
    expect(draft.body).toContain('work order for hot/cold mix bituminous leveling');
    expect(draft.body).toContain('RS-MHL-2026-PETITION01');
    expect(draft.body).not.toMatch(/yolov8/i);
    expect(draft.format).toBe('formal_petition');
  });

  it('generates commuter_damage format articulating vehicular suspension and tire wear claims', () => {
    const draft = generateComplaintDraft({
      reportId: 'RS-MHL-2026-DAMAGE01',
      damageType: 'rut_or_depression',
      location: { latitude: 30.7046, longitude: 76.7179 },
      format: 'commuter_damage',
    });

    expect(draft.subject).toBe('Road Damage Complaint – Rut / Depression – RS-MHL-2026-DAMAGE01');
    expect(draft.body).toContain('Transit & Vehicle Impact Claims:');
    expect(draft.body).toContain('Vehicular Suspension & Tire Damage');
    expect(draft.body).toContain('Traffic Bottlenecks');
    expect(draft.body).toContain('Requested Action:');
    expect(draft.body).toContain('RS-MHL-2026-DAMAGE01');
    expect(draft.body).not.toMatch(/yolov8/i);
    expect(draft.format).toBe('commuter_damage');
  });

  it('supports variationIndex to mismatch/shuffle salutations and claim phrasing', () => {
    const draft1 = generateComplaintDraft({
      reportId: 'RS-MHL-2026-V1',
      damageType: 'pothole',
      format: 'urgent_safety',
      variationIndex: 0,
    });
    const draft2 = generateComplaintDraft({
      reportId: 'RS-MHL-2026-V1',
      damageType: 'pothole',
      format: 'urgent_safety',
      variationIndex: 1,
    });

    expect(draft1.body).toContain('Dear Sir/Madam / Road Safety Cell,');
    expect(draft2.body).toContain('To: The Road Safety & Maintenance Officer,');
  });

  it('exports COMPLAINT_FORMATS metadata for UI formatting', () => {
    expect(COMPLAINT_FORMATS.length).toBe(4);
    const ids = COMPLAINT_FORMATS.map((f) => f.id);
    expect(ids).toEqual(['standard', 'urgent_safety', 'formal_petition', 'commuter_damage']);
  });

  // ─── Dynamic Authority Response Templates Tests ─────────────────────────────
  it('provides diverse realistic government authority responses with report ID injection', () => {
    expect(AUTHORITY_RESPONSE_TEMPLATES.length).toBeGreaterThanOrEqual(5);

    for (const t of AUTHORITY_RESPONSE_TEMPLATES) {
      const resp = t.generateBody('RS-MHL-2026-TEST', 'MC Mohali Works Division');
      expect(resp).toContain('RS-MHL-2026-TEST');
      expect(resp.length).toBeGreaterThan(50);
    }

    const dynamicResp = getDynamicAuthorityResponse('RS-MHL-2026-DYN01', 'work_order_issued');
    expect(dynamicResp.title).toBe('Work Order Issued');
    expect(dynamicResp.body).toContain('work order for cold/hot-mix bituminous patch repair has been sanctioned');
    expect(dynamicResp.body).toContain('RS-MHL-2026-DYN01');
  });
});
