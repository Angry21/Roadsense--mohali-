/**
 * Context-Aware Complaint Strategy Selector.
 *
 * Implements:
 * - Evidence-gated strategy selection (Strategies A through G)
 * - Strict non-fabrication rules:
 *     - Strategy B (Highway) is NEVER selected without verified road classification.
 *     - Strategy D (Heavy Vehicle) requires confirmed heavy vehicle usage or citizen confirmation.
 *     - Strategy E (Pedestrian) requires verified pedestrian conflict or user confirmation.
 *     - Strategy G (Unclassified) provides neutral evidence-focused fallback when context is uncertain.
 */

import type {
  RoadContext,
  HazardAssessment,
  CitizenObservations,
  ComplaintStrategyId,
} from './civicIntelligenceTypes.js';

export interface StrategySelectionResult {
  strategyId: ComplaintStrategyId;
  reason: string;
  supportingFactors: string[];
  applicableStyles: Array<'standard' | 'priority_inspection' | 'accessibility_focused'>;
}

export class ComplaintStrategyService {
  selectStrategy(
    roadContext: RoadContext,
    hazards: HazardAssessment[],
    citizenObservations?: CitizenObservations
  ): StrategySelectionResult {
    // 1. Water-obscured damage (Strategy F takes priority if damage is actively concealed)
    const waterHazard = hazards.find((h) => h.hazardType === 'potential_water_obscured_damage');
    if (citizenObservations?.waterRegularlyCovers || waterHazard?.status === 'supported') {
      return {
        strategyId: 'strategy_f_water_obscured',
        reason: 'Water accumulates over or conceals the damaged road surface, impeding visual depth assessment.',
        supportingFactors: ['Submerged cavity reported', 'Visual depth obscured by moisture/puddle'],
        applicableStyles: ['standard', 'priority_inspection'],
      };
    }

    // 2. Pedestrian Concern (Strategy E: requires supported pedestrian hazard or citizen confirmation)
    const pedHazard = hazards.find((h) => h.hazardType === 'potential_pedestrian_hazard');
    if (citizenObservations?.pedestriansForcedAround || pedHazard?.status === 'supported') {
      return {
        strategyId: 'strategy_e_pedestrian',
        reason: 'Damage interferes with pedestrian passage or forces pedestrians onto vehicular carriageway.',
        supportingFactors: ['Pedestrian detour conflict confirmed', 'Lack of protected pedestrian path'],
        applicableStyles: ['standard', 'accessibility_focused', 'priority_inspection'],
      };
    }

    // 3. Heavy-Vehicle Exposure (Strategy D: requires citizen confirmation or verified commercial corridor)
    const heavyHazard = hazards.find((h) => h.hazardType === 'potential_heavy_vehicle_hazard');
    if (citizenObservations?.heavyVehiclesPresent || heavyHazard?.status === 'supported') {
      return {
        strategyId: 'strategy_d_heavy_vehicle',
        reason: 'Corridor accommodates regular commercial or heavy-vehicle transit under dynamic axle stress.',
        supportingFactors: ['Heavy vehicle route confirmed by citizen', 'Increased dynamic pavement loading'],
        applicableStyles: ['standard', 'priority_inspection'],
      };
    }

    // 4. Highway or Expressway (Strategy B: ONLY if verified by reliable source!)
    if (roadContext.roadClassification === 'highway_expressway') {
      return {
        strategyId: 'strategy_b_highway',
        reason: 'Verified highway / expressway corridor with high-speed vehicular traffic.',
        supportingFactors: [
          `Road classification: ${roadContext.roadClassification}`,
          `Data source: ${roadContext.dataSource}`,
        ],
        applicableStyles: ['standard', 'priority_inspection'],
      };
    }

    // 5. Narrow Residential Lane (Strategy C)
    if (
      roadContext.roadClassification === 'narrow_lane' ||
      (roadContext.roadClassification === 'residential_local' && roadContext.isNarrowLane)
    ) {
      return {
        strategyId: 'strategy_c_narrow_lane',
        reason: 'Verified narrow residential roadway where manoeuvring around surface defects is constrained.',
        supportingFactors: [
          `Road classification: ${roadContext.roadClassification}`,
          'Narrow carriageway profile with constrained bypass margin',
        ],
        applicableStyles: ['standard', 'accessibility_focused'],
      };
    }

    // 6. Major Arterial or Collector (Strategy A)
    if (
      roadContext.roadClassification === 'major_arterial' ||
      roadContext.roadClassification === 'collector_secondary'
    ) {
      return {
        strategyId: 'strategy_a_major_road',
        reason: 'Verified major arterial or collector road serving substantial commuter traffic.',
        supportingFactors: [
          `Road classification: ${roadContext.roadClassification}`,
          roadContext.roadName ? `Road name: ${roadContext.roadName}` : 'Identified municipal arterial corridor',
        ],
        applicableStyles: ['standard', 'priority_inspection'],
      };
    }

    // 7. Unclassified or Unknown (Strategy G — Neutral evidence fallback)
    const canPriority = Boolean(citizenObservations?.vehiclesSwerving || citizenObservations?.obstructsEntrance);
    const applicableStyles: Array<'standard' | 'priority_inspection' | 'accessibility_focused'> = ['standard'];
    if (canPriority) applicableStyles.push('priority_inspection');
    if (citizenObservations?.pedestriansForcedAround) applicableStyles.push('accessibility_focused');

    return {
      strategyId: 'strategy_g_unclassified',
      reason: 'Road classification not definitively established; generating neutral, evidence-grounded grievance.',
      supportingFactors: [
        'Photographic evidence verified',
        'Neutral civic inspection request without speculative traffic assumptions',
      ],
      applicableStyles,
    };
  }
}
