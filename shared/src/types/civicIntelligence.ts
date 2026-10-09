/**
 * Smart Civic Intelligence & Context-Aware Complaint Types.
 *
 * Implements:
 * - Evidence-based road classification and contextual metadata
 * - Structured hazard assessments with explicit evidence tracking
 * - Separate data models for visual facts, geospatial context, citizen facts, and inferences
 * - Context-aware complaint strategy definitions and provenance records
 */

export type RoadClassification =
  | 'highway_expressway'
  | 'major_arterial'
  | 'collector_secondary'
  | 'residential_local'
  | 'narrow_lane'
  | 'service_road'
  | 'unclassified'
  | 'unknown';

export interface RoadContext {
  roadName?: string;
  roadClassification: RoadClassification;
  classificationEvidence?: string;
  osmFeatureTag?: string;
  nearbyLandmark?: string;
  isDivided?: boolean;
  hasServiceRoad?: boolean;
  isNarrowLane?: boolean;
  hasPedestrianInfrastructure?: boolean;
  connectsToMajorRoute?: boolean;
  dataSource: string;
  sourceUrl?: string;
  retrievedAt: string;
  confidence: 'high' | 'medium' | 'low' | 'unknown';
  limitations: string[];
  roadOwnership?: string;
  roadOwnershipVerified?: boolean;
}

export type HazardType =
  | 'potential_vehicle_hazard'
  | 'potential_heavy_vehicle_hazard'
  | 'potential_motorcycle_hazard'
  | 'potential_pedestrian_hazard'
  | 'potential_visibility_hazard'
  | 'potential_water_obscured_damage'
  | 'potential_lane_obstruction'
  | 'insufficient_evidence';

export type HazardStatus = 'supported' | 'possible' | 'not_established' | 'unknown';

export interface HazardAssessment {
  ruleId?: string;
  hazardType: HazardType;
  status: HazardStatus;
  evidence: string[];
  source: string;
  limitations: string[];
  citizenConfirmationRequired: boolean;
}

export interface CitizenObservations {
  vehiclesSwerving?: boolean;
  pedestriansForcedAround?: boolean;
  waterRegularlyCovers?: boolean;
  heavyVehiclesPresent?: boolean;
  obstructsEntrance?: boolean;
  additionalNotes?: string;
}

export type ComplaintStrategyId =
  | 'strategy_a_major_road'
  | 'strategy_b_highway'
  | 'strategy_c_narrow_lane'
  | 'strategy_d_heavy_vehicle'
  | 'strategy_e_pedestrian'
  | 'strategy_f_water_obscured'
  | 'strategy_g_unclassified';

export type ComplaintStyle = 'standard' | 'priority_inspection' | 'accessibility_focused';

export interface CivicIntelligenceRecord {
  civicIntelligenceId: string;
  reportId: string;
  analysisId?: string;
  locationId?: string;
  roadContextProvider: string;
  roadContextSourceUrl?: string;
  roadContextRetrievedAt: string;
  roadClassification: RoadClassification;
  roadClassificationEvidence?: string;
  roadName?: string;
  suggestedReportingChannel?: string;
  suggestedChannelEvidence?: string;
  actualRoadOwnership?: string;
  roadOwnershipVerified: boolean;
  hazardAssessments: HazardAssessment[];
  supportingEvidence: string[];
  unknownFactors: string[];
  selectedComplaintStrategy: ComplaintStrategyId;
  strategyReason: string;
  applicableStyles?: ComplaintStyle[];
  complaintDraftVersion: string;
  citizenObservations?: CitizenObservations;
  createdAt: string;
}

export interface SmartComplaintDraft {
  subject: string;
  body: string;
  style: ComplaintStyle;
  strategy: ComplaintStrategyId;
  strategyReason: string;
  applicableStyles?: ComplaintStyle[];
  reportId: string;
  locationSection: string;
  evidenceSummary: string;
  actionRequested: string;
  generatedAt: string;
  templateVersion: string;
  isEdited: boolean;
  editedAt?: string;
  approvedVersion?: {
    subject: string;
    body: string;
  };
}
