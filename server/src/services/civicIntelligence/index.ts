/**
 * Smart Civic Intelligence & Context-Aware Complaint Engine (Phase 2 & Phase 8).
 *
 * Unified Facade for:
 * - Road context resolution with fallback
 * - Evidence-based hazard assessment
 * - Strategy selection (Strategies A - G)
 * - Persuasive civic grievance composition
 * - Full audit provenance tracking
 */

import crypto from 'crypto';
import type {
  CivicIntelligenceInput,
  CivicIntelligenceResult,
  CivicIntelligenceRecord,
  RoadContext,
  HazardAssessment,
} from './civicIntelligenceTypes.js';
import { RoadContextService } from './roadContextService.js';
import { HazardAssessmentService } from './hazardAssessmentService.js';
import { ComplaintStrategyService } from './complaintStrategyService.js';
import { ComplaintComposer } from './complaintComposer.js';
import type { RoadContextProvider } from './civicIntelligenceTypes.js';

export * from './civicIntelligenceTypes.js';
export { CompositeRoadContextProvider } from './roadContextProvider.js';
export * from './roadContextService.js';
export * from './hazardAssessmentService.js';
export * from './complaintStrategyService.js';
export * from './complaintComposer.js';

export class CivicIntelligenceService {
  private roadContextService: RoadContextService;
  private hazardService: HazardAssessmentService;
  private strategyService: ComplaintStrategyService;
  private composer: ComplaintComposer;

  constructor(customProvider?: RoadContextProvider) {
    this.roadContextService = new RoadContextService(customProvider);
    this.hazardService = new HazardAssessmentService();
    this.strategyService = new ComplaintStrategyService();
    this.composer = new ComplaintComposer();
  }

  async processReportIntelligence(input: CivicIntelligenceInput): Promise<CivicIntelligenceResult> {
    const reportId = input.reportId;
    const cleanId = reportId.replace(/^RS-MHL-/, '');
    const intelligenceId = `INTEL-${cleanId}-${crypto.randomBytes(2).toString('hex')}`;
    const analysisId = input.analysisId || `ANL-${cleanId}`;
    const locationId = input.locationId || `LOC-${cleanId}`;

    // 1. Resolve verified road context
    const roadContext: RoadContext = await this.roadContextService.getRoadContext(
      input.location?.latitude,
      input.location?.longitude,
      input.location?.accuracyMeters
    );

    // 2. Perform evidence-based hazard assessment
    const hazards: HazardAssessment[] = this.hazardService.assessHazards({
      analysis: input.analysis,
      roadContext,
      imageDimensions: input.imageDimensions,
      citizenObservations: input.citizenObservations,
    });

    // 3. Select complaint strategy
    const strategyResult = this.strategyService.selectStrategy(
      roadContext,
      hazards,
      input.citizenObservations
    );

    // 4. Compose context-aware complaint draft
    const draft = this.composer.compose({
      reportId,
      analysis: input.analysis,
      location: input.location,
      locationNote: input.locationNote,
      routing: input.routing,
      roadContext,
      hazards,
      strategyId: strategyResult.strategyId,
      strategyReason: strategyResult.reason,
      applicableStyles: strategyResult.applicableStyles,
      citizenObservations: input.citizenObservations,
      style: input.style,
    });

    // 5. Build immutable civic intelligence provenance record (Phase 8)
    const supportingEvidence = hazards
      .filter((h) => h.status === 'supported' || h.status === 'possible')
      .flatMap((h) => h.evidence);

    const unknownFactors = hazards
      .flatMap((h) => h.limitations)
      .concat(roadContext.limitations);

    const intelligence: CivicIntelligenceRecord = {
      civicIntelligenceId: intelligenceId,
      reportId,
      analysisId,
      locationId,
      roadContextProvider: roadContext.dataSource,
      roadContextSourceUrl: roadContext.sourceUrl,
      roadContextRetrievedAt: roadContext.retrievedAt,
      roadClassification: roadContext.roadClassification,
      roadClassificationEvidence: roadContext.classificationEvidence,
      roadName: roadContext.roadName,
      suggestedReportingChannel: input.routing?.route?.authorityName,
      suggestedChannelEvidence: input.routing?.reason,
      actualRoadOwnership: roadContext.roadOwnership,
      roadOwnershipVerified: Boolean(roadContext.roadOwnershipVerified),
      hazardAssessments: hazards,
      supportingEvidence,
      unknownFactors,
      selectedComplaintStrategy: strategyResult.strategyId,
      strategyReason: strategyResult.reason,
      applicableStyles: strategyResult.applicableStyles,
      complaintDraftVersion: draft.templateVersion,
      citizenObservations: input.citizenObservations,
      createdAt: new Date().toISOString(),
    };

    return {
      intelligence,
      draft,
    };
  }
}

let civicIntelligenceSingleton: CivicIntelligenceService | null = null;

export function getCivicIntelligenceService(): CivicIntelligenceService {
  if (!civicIntelligenceSingleton) {
    civicIntelligenceSingleton = new CivicIntelligenceService();
  }
  return civicIntelligenceSingleton;
}
