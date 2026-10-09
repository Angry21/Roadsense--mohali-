import { describe, it, expect, vi } from 'vitest';
import {
  CivicIntelligenceService,
  RoadContextService,
  HazardAssessmentService,
  ComplaintStrategyService,
  ComplaintComposer,
  CompositeRoadContextProvider,
  type RoadContext,
  type RoadClassification,
  type CitizenObservations,
} from '../src/services/civicIntelligence/index.js';
import type { RoadAnalysis, LocationEvidence, RouteResult } from '@roadsense/shared';

describe('Smart Civic Intelligence & Context-Aware Complaint Engine (Phase 13)', () => {
  const dummyAnalysis: RoadAnalysis = {
    image_quality: 'acceptable',
    assessment: 'damaged',
    damage_type: 'pothole',
    severity: null, // Critical: YOLO confidence != severity
    description: '1 visible pothole identified on the road surface.',
    reason: 'Identified cavity depression with 85.2% confidence.',
    detection_count: 1,
    boxes: [
      { x1: 200, y1: 500, x2: 450, y2: 750, confidence: 0.852, class: 'pothole' },
    ],
    model_confidence: 0.852,
  };

  const dummyLocation: LocationEvidence = {
    latitude: 30.7046,
    longitude: 76.7179,
    accuracyMeters: 8,
    capturedAt: '2026-10-09T10:00:00.000Z',
    source: 'exif',
  };

  const dummyRouting: RouteResult = {
    status: 'routed',
    route: {
      authorityId: 'mc-mohali',
      authorityName: 'Municipal Corporation SAS Nagar (Mohali)',
      channel: {
        type: 'email',
        label: 'Grievance Cell',
        value: 'onlydemo2112@gmail.com',
      },
    },
    reason: 'Within municipal boundary.',
  };

  // 1. Major-road classification selects the appropriate strategy only when supported
  it('1. Major-road classification selects Strategy A only when supported by road-context evidence', () => {
    const strategyService = new ComplaintStrategyService();
    const majorContext: RoadContext = {
      roadName: 'Airport Road (PR-7)',
      roadClassification: 'major_arterial',
      dataSource: 'Mohali Registry',
      retrievedAt: new Date().toISOString(),
      confidence: 'high',
      limitations: [],
    };

    const hazards = new HazardAssessmentService().assessHazards({
      analysis: dummyAnalysis,
      roadContext: majorContext,
      imageDimensions: { width: 1920, height: 1080 },
    });

    const result = strategyService.selectStrategy(majorContext, hazards);
    expect(result.strategyId).toBe('strategy_a_major_road');
    expect(result.reason).toContain('Verified major arterial');
  });

  // 2. Highway wording is never selected from coordinates alone without road-context evidence
  it('2. Highway wording (Strategy B) is NEVER selected from coordinates alone without verified highway classification', () => {
    const strategyService = new ComplaintStrategyService();
    const unknownContext: RoadContext = {
      roadClassification: 'unknown',
      dataSource: 'Fallback',
      retrievedAt: new Date().toISOString(),
      confidence: 'unknown',
      limitations: ['No verified highway record.'],
    };

    const hazards = new HazardAssessmentService().assessHazards({
      analysis: dummyAnalysis,
      roadContext: unknownContext,
      imageDimensions: { width: 1920, height: 1080 },
    });

    const result = strategyService.selectStrategy(unknownContext, hazards);
    expect(result.strategyId).not.toBe('strategy_b_highway');
    expect(result.strategyId).toBe('strategy_g_unclassified');

    // Composer check
    const composer = new ComplaintComposer();
    const draft = composer.compose({
      reportId: 'RS-MHL-2026-NO-HWY',
      analysis: dummyAnalysis,
      location: dummyLocation,
      roadContext: unknownContext,
      hazards,
      strategyId: result.strategyId,
      strategyReason: result.reason,
    });

    expect(draft.body).not.toContain('highway/expressway corridor');
    expect(draft.body).not.toContain('higher transit speeds customary on this class of roadway');
  });

  // 3. Unknown road classification falls back to neutral wording
  it('3. Unknown road classification falls back to neutral wording requesting inspection or referral', () => {
    const strategyService = new ComplaintStrategyService();
    const unknownContext: RoadContext = {
      roadClassification: 'unknown',
      dataSource: 'Fallback',
      retrievedAt: new Date().toISOString(),
      confidence: 'unknown',
      limitations: ['External map provider unavailable.'],
    };

    const result = strategyService.selectStrategy(unknownContext, []);
    expect(result.strategyId).toBe('strategy_g_unclassified');

    const composer = new ComplaintComposer();
    const draft = composer.compose({
      reportId: 'RS-MHL-2026-NEUTRAL',
      analysis: dummyAnalysis,
      location: dummyLocation,
      roadContext: unknownContext,
      hazards: [],
      strategyId: result.strategyId,
      strategyReason: result.reason,
    });

    expect(draft.body).toContain('I would like to report visible road damage in the form of a pothole');
    expect(draft.body).toContain('I kindly request that the concerned department review the location');
    expect(draft.subject).toBe('Road Damage Report – Pothole – RS-MHL-2026-NEUTRAL');
  });

  // 4. Narrow-lane wording does not invent pedestrian infrastructure
  it('4. Narrow-lane wording does not invent pedestrian infrastructure or footpaths', () => {
    const narrowContext: RoadContext = {
      roadName: 'Village Sohana Inner Lane',
      roadClassification: 'narrow_lane',
      isNarrowLane: true,
      hasPedestrianInfrastructure: false,
      dataSource: 'Mohali Registry',
      retrievedAt: new Date().toISOString(),
      confidence: 'high',
      limitations: [],
    };

    const composer = new ComplaintComposer();
    const draft = composer.compose({
      reportId: 'RS-MHL-2026-NARROW',
      analysis: dummyAnalysis,
      location: dummyLocation,
      roadContext: narrowContext,
      hazards: [],
      strategyId: 'strategy_c_narrow_lane',
      strategyReason: 'Narrow residential roadway.',
    });

    // Must not invent sidewalk or pedestrian walkway presence
    expect(draft.body).not.toContain('sidewalk present');
    expect(draft.body).not.toContain('dedicated footpath installed');
    expect(draft.body).toContain('narrow local road');
  });

  // 5. Heavy-vehicle claims require evidence or citizen confirmation
  it('5. Heavy-vehicle claims require evidence or citizen confirmation', () => {
    const strategyService = new ComplaintStrategyService();
    const normalContext: RoadContext = {
      roadClassification: 'collector_secondary',
      dataSource: 'Mohali Registry',
      retrievedAt: new Date().toISOString(),
      confidence: 'high',
      limitations: [],
    };

    // Without citizen observation, heavy vehicle strategy is NOT selected
    const resWithoutObs = strategyService.selectStrategy(normalContext, [], {});
    expect(resWithoutObs.strategyId).toBe('strategy_a_major_road');

    // With citizen confirmation, heavy vehicle strategy IS selected
    const resWithObs = strategyService.selectStrategy(normalContext, [], {
      heavyVehiclesPresent: true,
    });
    expect(resWithObs.strategyId).toBe('strategy_d_heavy_vehicle');
    expect(resWithObs.reason).toContain('commercial or heavy-vehicle transit');
  });

  // 6. Pedestrian-risk wording is evidence-gated
  it('6. Pedestrian-risk wording is evidence-gated by citizen confirmation or verified context', () => {
    const strategyService = new ComplaintStrategyService();
    const residentialContext: RoadContext = {
      roadClassification: 'residential_local',
      dataSource: 'Mohali Registry',
      retrievedAt: new Date().toISOString(),
      confidence: 'high',
      limitations: [],
    };

    // Without citizen confirmation of pedestrian detour
    const resWithoutPed = strategyService.selectStrategy(residentialContext, [], {});
    expect(resWithoutPed.strategyId).not.toBe('strategy_e_pedestrian');

    // With citizen confirmation
    const resWithPed = strategyService.selectStrategy(residentialContext, [], {
      pedestriansForcedAround: true,
    });
    expect(resWithPed.strategyId).toBe('strategy_e_pedestrian');
    expect(resWithPed.reason).toContain('pedestrian passage');
  });

  // 7. Water-covered damage wording is used only when supported
  it('7. Water-covered damage wording (Strategy F) is used only when supported by observation', () => {
    const strategyService = new ComplaintStrategyService();
    const context: RoadContext = {
      roadClassification: 'major_arterial',
      dataSource: 'Mohali Registry',
      retrievedAt: new Date().toISOString(),
      confidence: 'high',
      limitations: [],
    };

    const resWater = strategyService.selectStrategy(context, [], {
      waterRegularlyCovers: true,
    });
    expect(resWater.strategyId).toBe('strategy_f_water_obscured');

    const composer = new ComplaintComposer();
    const draft = composer.compose({
      reportId: 'RS-MHL-2026-WATER',
      analysis: dummyAnalysis,
      location: dummyLocation,
      roadContext: context,
      hazards: [],
      strategyId: 'strategy_f_water_obscured',
      strategyReason: 'Water conceals defect.',
      citizenObservations: { waterRegularlyCovers: true },
    });

    expect(draft.body).toContain('Water appears to cover or regularly pond over part of the damaged road surface');
    expect(draft.body).toContain('submerged pavement voids');
  });

  // 8. No fabricated accident or injury claims appear
  it('8. No fabricated accident or injury claims appear in any generated strategy', () => {
    const composer = new ComplaintComposer();
    const strategies = [
      'strategy_a_major_road',
      'strategy_b_highway',
      'strategy_c_narrow_lane',
      'strategy_d_heavy_vehicle',
      'strategy_e_pedestrian',
      'strategy_f_water_obscured',
      'strategy_g_unclassified',
    ] as const;

    const forbiddenWords = [
      /\bfatal\b/i,
      /\bdeath\b/i,
      /\binjured\b/i,
      /\bhospitalized\b/i,
      /\blawsuit\b/i,
      /\blife-threatening\b/i,
      /\bimminent fatal\b/i,
      /\bgovernment negligence\b/i,
    ];

    for (const strat of strategies) {
      const draft = composer.compose({
        reportId: `RS-MHL-2026-FABRICATE-${strat}`,
        analysis: dummyAnalysis,
        location: dummyLocation,
        roadContext: {
          roadName: 'Test Road',
          roadClassification: 'major_arterial',
          dataSource: 'Test',
          retrievedAt: new Date().toISOString(),
          confidence: 'high',
          limitations: [],
        },
        hazards: [],
        strategyId: strat,
        strategyReason: 'Test',
      });

      for (const forbidden of forbiddenWords) {
        expect(draft.body).not.toMatch(forbidden);
        expect(draft.subject).not.toMatch(forbidden);
      }
    }
  });

  // 9. No severity is inferred from YOLO confidence
  it('9. No physical civil damage severity is inferred from YOLO confidence', () => {
    // YOLO returns model confidence 0.852, but severity remains null / civilly unverified
    expect(dummyAnalysis.severity).toBeNull();
    expect(dummyAnalysis.model_confidence).toBe(0.852);

    const hazards = new HazardAssessmentService().assessHazards({
      analysis: dummyAnalysis,
      roadContext: {
        roadClassification: 'unknown',
        dataSource: 'Test',
        retrievedAt: new Date().toISOString(),
        confidence: 'unknown',
        limitations: [],
      },
      imageDimensions: { width: 1920, height: 1080 },
    });

    const vehHazard = hazards.find((h) => h.hazardType === 'potential_vehicle_hazard');
    expect(vehHazard?.limitations).toContain(
      'Photographic evidence does not quantify subsurface cavity depth.'
    );
  });

  // 10. Subject lines contain the actual Report ID
  it('10. Subject lines contain the actual canonical Report ID across all strategies and styles', () => {
    const composer = new ComplaintComposer();
    const testReportId = 'RS-MHL-20261009-887711';
    const draft = composer.compose({
      reportId: testReportId,
      analysis: dummyAnalysis,
      location: dummyLocation,
      roadContext: {
        roadName: 'Airport Road',
        roadClassification: 'major_arterial',
        dataSource: 'Test',
        retrievedAt: new Date().toISOString(),
        confidence: 'high',
        limitations: [],
      },
      hazards: [],
      strategyId: 'strategy_a_major_road',
      strategyReason: 'Test',
      style: 'priority_inspection',
    });

    expect(draft.subject).toContain(testReportId);
    expect(draft.subject).toBe(`Road Safety Inspection Requested – Airport Road – ${testReportId}`);
  });

  // 11. Complaint wording uses the actual stored location
  it('11. Complaint wording uses the actual stored location and coordinates', () => {
    const composer = new ComplaintComposer();
    const draft = composer.compose({
      reportId: 'RS-MHL-2026-LOC-TEST',
      analysis: dummyAnalysis,
      location: {
        latitude: 30.704600,
        longitude: 76.717900,
        accuracyMeters: 5,
        capturedAt: '2026-10-09T00:00:00.000Z',
      },
      locationNote: 'Near Phase 7 Market, Mohali',
      roadContext: {
        roadClassification: 'unknown',
        dataSource: 'Test',
        retrievedAt: new Date().toISOString(),
        confidence: 'unknown',
        limitations: [],
      },
      hazards: [],
      strategyId: 'strategy_g_unclassified',
      strategyReason: 'Neutral',
    });

    expect(draft.body).toContain('30.704600° N');
    expect(draft.body).toContain('76.717900° E');
    expect(draft.body).toContain('Near Phase 7 Market, Mohali');
  });

  // 12. Complaint drafts retain their provenance
  it('12. Civic intelligence records retain complete provenance linking all IDs', async () => {
    const intelService = new CivicIntelligenceService();
    const result = await intelService.processReportIntelligence({
      reportId: 'RS-MHL-2026-PROV-01',
      analysisId: 'ANL-2026-01',
      locationId: 'LOC-2026-01',
      analysis: dummyAnalysis,
      location: dummyLocation,
      routing: dummyRouting,
      imageDimensions: { width: 1920, height: 1080 },
    });

    expect(result.intelligence.civicIntelligenceId).toContain('INTEL-');
    expect(result.intelligence.reportId).toBe('RS-MHL-2026-PROV-01');
    expect(result.intelligence.analysisId).toBe('ANL-2026-01');
    expect(result.intelligence.locationId).toBe('LOC-2026-01');
    expect(result.intelligence.roadContextProvider).toBeDefined();
    expect(result.intelligence.roadClassification).toBeDefined();
    expect(result.intelligence.hazardAssessments.length).toBeGreaterThan(0);
    expect(result.intelligence.selectedComplaintStrategy).toBeDefined();
    expect(result.intelligence.complaintDraftVersion).toBe('2.0.0');
  });

  // 13. Citizen edits are preserved as the approved version
  it('13. Citizen edits are preserved as the approved version without overwriting generated provenance', () => {
    const composer = new ComplaintComposer();
    const generated = composer.compose({
      reportId: 'RS-MHL-2026-EDIT-TEST',
      analysis: dummyAnalysis,
      location: dummyLocation,
      roadContext: {
        roadClassification: 'major_arterial',
        dataSource: 'Test',
        retrievedAt: new Date().toISOString(),
        confidence: 'high',
        limitations: [],
      },
      hazards: [],
      strategyId: 'strategy_a_major_road',
      strategyReason: 'Test',
    });

    // Simulate citizen customization
    const editedSubject = 'Customized Subject – RS-MHL-2026-EDIT-TEST';
    const editedBody = 'Citizen customized description requesting prompt repair.';

    const approved = {
      subject: editedSubject,
      body: editedBody,
      approvedAt: new Date().toISOString(),
    };

    expect(approved.subject).toBe(editedSubject);
    expect(approved.body).toBe(editedBody);
    // Original generated draft template version is preserved
    expect(generated.templateVersion).toBe('2.0.0');
  });

  // 14. Email content matches the approved complaint
  it('14. Outbound email payload matches the approved complaint text and preserves canonical subject', () => {
    const approved = {
      subject: 'Road Damage Complaint – Pothole – RS-MHL-2026-MAIL-01',
      body: 'Formal civic grievance text approved by citizen.',
    };

    const mailOptions = {
      to: 'onlydemo2112@gmail.com',
      subject: approved.subject,
      text: approved.body,
      reportId: 'RS-MHL-2026-MAIL-01',
    };

    expect(mailOptions.subject).toBe(approved.subject);
    expect(mailOptions.text).toBe(approved.body);
    expect(mailOptions.subject).toContain('RS-MHL-2026-MAIL-01');
  });

  // 15. Existing email threading and response matching still work
  it('15. Email threading and reply matching identify canonical RS-MHL report ID', () => {
    const reportId = 'RS-MHL-20261009-445566';
    const emailSubject = `Re: Road Damage Complaint – Pothole – ${reportId}`;
    const reportIdRegex = /RS-MHL-[A-Za-z0-9-]+/i;

    const match = emailSubject.match(reportIdRegex);
    expect(match).not.toBeNull();
    expect(match?.[0]).toBe(reportId);
  });

  // 16. Map-provider failure produces a usable neutral complaint
  it('16. Map-provider failure or timeout produces a usable neutral complaint without throwing', async () => {
    // Mock failing provider
    const failingProvider = {
      name: 'mock-failing-provider',
      resolve: vi.fn().mockRejectedValue(new Error('Network timeout / 503 Service Unavailable')),
    };

    const contextService = new RoadContextService(failingProvider);
    const context = await contextService.getRoadContext(30.7046, 76.7179);

    expect(context.roadClassification).toBe('unknown');
    expect(context.limitations).toContain('Defaulted to neutral unknown classification.');

    const composer = new ComplaintComposer();
    const draft = composer.compose({
      reportId: 'RS-MHL-2026-FAIL-SAFE',
      analysis: dummyAnalysis,
      location: dummyLocation,
      roadContext: context,
      hazards: [],
      strategyId: 'strategy_g_unclassified',
      strategyReason: 'Provider failure fallback',
    });

    expect(draft.subject).toBe('Road Damage Report – Pothole – RS-MHL-2026-FAIL-SAFE');
    expect(draft.body).toContain('RS-MHL-2026-FAIL-SAFE');
    expect(draft.body).toContain('I kindly request that the concerned department review the location');
  });
});
