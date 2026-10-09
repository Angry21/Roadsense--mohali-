/**
 * Server-side Civic Intelligence Type Definitions.
 * Re-exports shared types and defines provider/service internal interfaces.
 */

import type {
  RoadClassification,
  RoadContext,
  HazardType,
  HazardStatus,
  HazardAssessment,
  CitizenObservations,
  ComplaintStrategyId,
  ComplaintStyle,
  CivicIntelligenceRecord,
  SmartComplaintDraft,
  RoadAnalysis,
  LocationEvidence,
  RouteResult,
} from '@roadsense/shared';

export type {
  RoadClassification,
  RoadContext,
  HazardType,
  HazardStatus,
  HazardAssessment,
  CitizenObservations,
  ComplaintStrategyId,
  ComplaintStyle,
  CivicIntelligenceRecord,
  SmartComplaintDraft,
  RoadAnalysis,
  LocationEvidence,
  RouteResult,
};

export interface RoadContextProvider {
  name: string;
  resolve(latitude: number, longitude: number, accuracyMeters?: number): Promise<RoadContext>;
}

export interface CivicIntelligenceInput {
  reportId: string;
  analysisId?: string;
  locationId?: string;
  analysis?: RoadAnalysis | null;
  location?: LocationEvidence | null;
  locationNote?: string;
  routing?: RouteResult | null;
  imageDimensions?: { width: number; height: number };
  citizenObservations?: CitizenObservations;
  style?: ComplaintStyle;
}

export interface CivicIntelligenceResult {
  intelligence: CivicIntelligenceRecord;
  draft: SmartComplaintDraft;
}
