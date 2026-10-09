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
      let status: HazardStatus = 'possible';

      if (count > 1) {
        evidence.push(`${count} distinct potholes identified on visible pavement.`);
      } else {
        evidence.push('Single pothole cavity identified on road surface.');
      }

      if (maxBoxAreaRatio > 0.03) {
        evidence.push(`Detected cavity occupies prominent portion (${(maxBoxAreaRatio * 100).toFixed(1)}%) of photographed area.`);
        status = 'supported';
      }

      if (isForegroundDamage) {
        evidence.push('Pothole sits directly within the foreground vehicular travel alignment.');
        status = 'supported';
      }

      if (citizenObservations?.vehiclesSwerving) {
        evidence.push('Citizen observation confirmed vehicles actively swerve to avoid this defect.');
        status = 'supported';
      }

      assessments.push({
        hazardType: 'potential_vehicle_hazard',
        status,
        evidence,
        source: 'Visual Geometry & Citizen Observation',
        limitations: [
          'Photographic evidence does not quantify subsurface cavity depth.',
          'Traffic flow impact depends on vehicle approach speed and driver visibility.',
        ],
        citizenConfirmationRequired: false,
      });
    }

    // 2. Potential Motorcycle / Two-Wheeler Hazard
    if (hasPothole) {
      const evidence = [
        'Abrupt asphalt depression breaks tire contact patch for narrow-track two-wheelers.',
      ];
      if (count > 1) {
        evidence.push('Multiple consecutive defects elevate loss-of-balance probability.');
      }

      assessments.push({
        hazardType: 'potential_motorcycle_hazard',
        status: hasPothole ? 'supported' : 'possible',
        evidence,
        source: 'Pavement Disruption Physics',
        limitations: [
          'Vulnerability depends on speed and lighting conditions.',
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

      if (citizenObservations?.pedestriansForcedAround) {
        status = 'supported';
        evidence.push('Citizen confirmed pedestrians are forced to divert onto the vehicular carriageway around the defect.');
      } else if (roadContext.isNarrowLane && !roadContext.hasPedestrianInfrastructure) {
        status = 'possible';
        evidence.push('Narrow roadway lacks dedicated pedestrian separation or footpath.');
        limitations.push('Pedestrian conflict is plausible given narrow geometry, but citizen confirmation is required.');
        confirmationRequired = true;
      } else {
        status = 'not_established';
        limitations.push('No pedestrian infrastructure absence or foot traffic conflict established.');
      }

      assessments.push({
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

      if (citizenObservations?.heavyVehiclesPresent) {
        status = 'supported';
        evidence.push('Citizen confirmed heavy commercial/freight vehicles regularly use this corridor.');
      } else if (roadContext.roadClassification === 'highway_expressway') {
        status = 'possible';
        evidence.push('Road is classified as a highway/expressway where multi-axle transit is customary.');
        limitations.push('Classification does not establish real-time axle volumes; citizen confirmation advised.');
        confirmationRequired = true;
      } else {
        status = 'not_established';
        limitations.push('Heavy vehicle route status not established without traffic survey or user confirmation.');
      }

      assessments.push({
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
