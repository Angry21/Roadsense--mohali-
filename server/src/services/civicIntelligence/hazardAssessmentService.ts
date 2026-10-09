/**
 * Evidence-Based Hazard Assessment Service.
 *
 * Implements:
 * - Structured hazard consequences assessment from real visual evidence and verified road context
 * - Explicit distinction between visual facts, geospatial context, citizen facts, and inferences
 * - Strict safety gates:
 *     - No fake risk scores or calibrated probabilities
 *     - Never claim heavy-vehicle danger without verified usage or citizen observation
 *     - Never assert pedestrian danger without citizen confirmation or pedestrian infrastructure evidence
 *     - Never infer civil depth or structural severity from YOLO confidence
 */

import type {
  RoadAnalysis,
  RoadContext,
  HazardAssessment,
  HazardStatus,
  CitizenObservations,
} from './civicIntelligenceTypes.js';

export interface HazardEvaluationInput {
  analysis?: RoadAnalysis | null;
  roadContext: RoadContext;
  imageDimensions?: { width: number; height: number };
  citizenObservations?: CitizenObservations;
}

export class HazardAssessmentService {
  assessHazards(input: HazardEvaluationInput): HazardAssessment[] {
    const assessments: HazardAssessment[] = [];
    const { analysis, roadContext, imageDimensions, citizenObservations } = input;

    const count = analysis?.detection_count ?? (analysis?.boxes?.length ?? 0);
    const hasPothole = count > 0 || analysis?.damage_type === 'pothole';
    const boxes = analysis?.boxes ?? [];

    // Calculate maximum box area ratio relative to image if dimensions available
    let maxBoxAreaRatio = 0;
    let isForegroundDamage = false;

    if (imageDimensions && imageDimensions.width > 0 && imageDimensions.height > 0 && boxes.length > 0) {
      const totalImgArea = imageDimensions.width * imageDimensions.height;
      for (const box of boxes) {
        const boxWidth = Math.max(0, box.x2 - box.x1);
        const boxHeight = Math.max(0, box.y2 - box.y1);
        const areaRatio = (boxWidth * boxHeight) / totalImgArea;
        if (areaRatio > maxBoxAreaRatio) {
          maxBoxAreaRatio = areaRatio;
        }

        // Lower 45% of image corresponds to foreground / vehicle travel path
        const centerY = (box.y1 + box.y2) / 2;
        if (centerY > imageDimensions.height * 0.55) {
          isForegroundDamage = true;
        }
      }
    }

    // 1. Potential Vehicle Hazard (Manoeuvring / Lane Impact)
    if (hasPothole) {
      const evidence: string[] = [];
      const limitations: string[] = [
        'Photographic evidence does not quantify subsurface cavity depth.',
        'Traffic flow impact depends on actual vehicle approach speed, lane position, and driver visibility.',
      ];
      let ruleId = 'RULE_VIS_SINGLE_DETECTION';
      let status: HazardStatus = 'possible';

      if (count > 1) {
        ruleId = 'RULE_VIS_MULTI_DETECTION';
        evidence.push(`${count} distinct surface cavities identified on visible pavement.`);
        limitations.push('Multiple detections document distinct visual defects, not cumulative road degradation.');
      } else {
        evidence.push('Single pothole cavity identified on road surface.');
      }

      if (maxBoxAreaRatio > 0.03) {
        ruleId = 'RULE_VIS_BBOX_PROMINENCE';
        evidence.push(`Detected cavity occupies ${(maxBoxAreaRatio * 100).toFixed(1)}% of photographed frame.`);
        limitations.push('Heuristic bounding-box area indicates visual prominence, not structural or engineering severity.');
      }

      if (isForegroundDamage) {
        ruleId = 'RULE_VIS_FOREGROUND_POSITION';
        evidence.push('Cavity appears in the lower foreground section of the photograph.');
        limitations.push('Image foreground position indicates photo vantage, but does not prove actual vehicle wheel trajectory.');
      }

      if (citizenObservations?.vehiclesSwerving) {
        ruleId = 'RULE_OBS_VEHICLES_SWERVING';
        evidence.push('Citizen observation confirmed vehicles actively swerve to avoid this defect.');
        status = 'supported';
      }

      assessments.push({
        ruleId,
        hazardType: 'potential_vehicle_hazard',
        status,
        evidence,
        source: citizenObservations?.vehiclesSwerving
          ? 'Citizen Observation & Visual Geometry'
          : 'Visual Geometry (Uncalibrated)',
        limitations,
        citizenConfirmationRequired: status !== 'supported',
      });
    }

    // 2. Potential Motorcycle / Two-Wheeler Hazard
    if (hasPothole) {
      const evidence = [
        'Abrupt asphalt depression breaks tire contact patch for narrow-track two-wheelers.',
      ];
      if (count > 1) {
        evidence.push('Multiple consecutive defects elevate steering disturbance probability.');
      }

      assessments.push({
        ruleId: 'RULE_PHYS_TWO_WHEELER_PROFILE',
        hazardType: 'potential_motorcycle_hazard',
        status: 'possible',
        evidence,
        source: 'Pavement Disruption Physics',
        limitations: [
          'Vulnerability depends on rider approach speed, visibility, and lighting conditions.',
          'Single monocular photograph cannot calibrate actual encounter severity.',
        ],
        citizenConfirmationRequired: false,
      });
    }

    // 3. Potential Pedestrian Hazard
    {
      const evidence: string[] = [];
      const limitations: string[] = [];
      let status: HazardStatus = 'not_established';
      let confirmationRequired = false;
      let ruleId = 'RULE_CTX_PEDESTRIAN_DEFAULT';

      if (citizenObservations?.pedestriansForcedAround) {
        status = 'supported';
        ruleId = 'RULE_OBS_PEDESTRIAN_CONFLICT';
        evidence.push('Citizen confirmed pedestrians are forced to divert onto the vehicular carriageway around the defect.');
      } else if (roadContext.isNarrowLane && !roadContext.hasPedestrianInfrastructure) {
        status = 'possible';
        ruleId = 'RULE_CTX_NARROW_LANE_PEDESTRIAN';
        evidence.push('Narrow roadway lacks dedicated pedestrian separation or footpath.');
        limitations.push('Pedestrian conflict is plausible given narrow geometry, but citizen confirmation is required.');
        confirmationRequired = true;
      } else {
        status = 'not_established';
        limitations.push('No pedestrian infrastructure absence or foot traffic conflict established.');
      }

      assessments.push({
        ruleId,
        hazardType: 'potential_pedestrian_hazard',
        status,
        evidence,
        source: citizenObservations?.pedestriansForcedAround
          ? 'Citizen Observation'
          : 'Road Context Geometry',
        limitations,
        citizenConfirmationRequired: confirmationRequired,
      });
    }

    // 4. Potential Heavy Vehicle Hazard
    {
      const evidence: string[] = [];
      const limitations: string[] = [];
      let status: HazardStatus = 'not_established';
      let confirmationRequired = false;
      let ruleId = 'RULE_CTX_HEAVY_DEFAULT';

      if (citizenObservations?.heavyVehiclesPresent) {
        status = 'supported';
        ruleId = 'RULE_OBS_HEAVY_VEHICLE';
        evidence.push('Citizen confirmed heavy commercial/freight vehicles regularly use this corridor.');
      } else if (roadContext.roadClassification === 'highway_expressway') {
        status = 'possible';
        ruleId = 'RULE_CTX_HIGHWAY_HEAVY';
        evidence.push('Road is classified as a highway/expressway where multi-axle transit is customary.');
        limitations.push('Classification does not establish real-time axle volumes; citizen confirmation advised.');
        confirmationRequired = true;
      } else {
        status = 'not_established';
        limitations.push('Heavy vehicle route status not established without traffic survey or user confirmation.');
      }

      assessments.push({
        ruleId,
        hazardType: 'potential_heavy_vehicle_hazard',
        status,
        evidence,
        source: citizenObservations?.heavyVehiclesPresent
          ? 'Citizen Observation'
          : 'Road Classification Evidence',
        limitations,
        citizenConfirmationRequired: confirmationRequired,
      });
    }

    // 5. Potential Water-Obscured Damage
    {
      const evidence: string[] = [];
      let status: HazardStatus = 'not_established';

      if (citizenObservations?.waterRegularlyCovers) {
        status = 'supported';
        evidence.push('Citizen reported water regularly ponds over or submerges the pothole.');
      }

      assessments.push({
        ruleId: 'RULE_OBS_WATER_POOLING',
        hazardType: 'potential_water_obscured_damage',
        status,
        evidence,
        source: 'Citizen Observation & Environmental Context',
        limitations: [
          'Subsurface moisture intrusion cannot be verified from a single photograph alone.',
        ],
        citizenConfirmationRequired: status === 'not_established',
      });
    }

    // 6. Potential Lane Obstruction / Swerving
    if (citizenObservations?.vehiclesSwerving || citizenObservations?.obstructsEntrance) {
      const evidence: string[] = [];
      if (citizenObservations?.vehiclesSwerving) {
        evidence.push('Vehicles observed swerving across lane markings to bypass cavity.');
      }
      if (citizenObservations?.obstructsEntrance) {
        evidence.push('Defect directly obstructs an active sector entrance or transit driveway.');
      }

      assessments.push({
        ruleId: 'RULE_OBS_LANE_OBSTRUCTION',
        hazardType: 'potential_lane_obstruction',
        status: 'supported',
        evidence,
        source: 'Citizen Observation',
        limitations: ['Localized obstruction based on verified user observation.'],
        citizenConfirmationRequired: false,
      });
    }

    return assessments;
  }
}
