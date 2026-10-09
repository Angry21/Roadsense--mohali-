/**
 * Smart Civic Complaint Composer.
 *
 * Implements:
 * - Dynamic context-aware grievance text synthesis for Strategies A through G
 * - Multi-style outputs: Standard, Priority Inspection, Accessibility-Focused
 * - Dynamic verified subject lines embedding canonical Report ID
 * - Strict civic non-fabrication safeguards (no fake injuries, legal accusations, or unverified claims)
 */

import type {
  RoadContext,
  HazardAssessment,
  CitizenObservations,
  ComplaintStrategyId,
  ComplaintStyle,
  SmartComplaintDraft,
  RoadAnalysis,
  LocationEvidence,
  RouteResult,
} from './civicIntelligenceTypes.js';

export interface ComposerInput {
  reportId: string;
  analysis?: RoadAnalysis | null;
  location?: LocationEvidence | null;
  locationNote?: string;
  routing?: RouteResult | null;
  roadContext: RoadContext;
  hazards: HazardAssessment[];
  strategyId: ComplaintStrategyId;
  strategyReason: string;
  applicableStyles?: ComplaintStyle[];
  citizenObservations?: CitizenObservations;
  style?: ComplaintStyle;
}

export class ComplaintComposer {
  compose(input: ComposerInput): SmartComplaintDraft {
    const {
      reportId,
      analysis,
      location,
      locationNote,
      routing,
      roadContext,
      hazards,
      strategyId,
      strategyReason,
      applicableStyles,
      citizenObservations,
    } = input;
    const style: ComplaintStyle = input.style || 'standard';

    const count = analysis?.detection_count ?? (analysis?.boxes?.length ?? 1);
    const defectLabel = count > 1 ? 'potholes' : 'a pothole';
    const defectTitle = count > 1 ? 'Potholes' : 'Pothole';

    // 1. Build Location Section with validated provenance
    let locationSection = '';
    if (location) {
      let coords = `Latitude: ${location.latitude.toFixed(6)}° N\nLongitude: ${location.longitude.toFixed(6)}° E`;

      // GPS accuracy provenance: include accuracy ONLY when supplied by an actual GPS source
      if (
        typeof location.accuracyMeters === 'number' &&
        location.accuracyMeters > 0 &&
        location.source !== 'MANUAL_MAP_PIN' &&
        location.source !== 'manual'
      ) {
        coords += `\nGPS Accuracy: ±${Math.round(location.accuracyMeters)} metres`;
      } else if (location.source === 'MANUAL_MAP_PIN' || location.source === 'manual') {
        coords += '\nLocation Source: Manually selected on map (GPS accuracy not applicable)';
      }

      if (locationNote && locationNote.trim().length > 0) {
        locationSection = `Location / Landmark: ${locationNote.trim()}\n${coords}`;
      } else if (roadContext.roadName && roadContext.confidence !== 'unknown') {
        locationSection = `Road / Corridor: ${roadContext.roadName}\n${coords}`;
      } else {
        locationSection = coords;
      }
    } else if (locationNote && locationNote.trim().length > 0) {
      locationSection = `Location: ${locationNote.trim()} (Coordinates not attached)`;
    } else {
      locationSection = 'Location: Coordinates not available (captured without GPS).';
    }

    // 2. Generate Smart Subject Line (Phase 7)
    const subject = this.composeSmartSubject(
      reportId,
      defectTitle,
      roadContext,
      strategyId,
      style
    );

    // 3. Compose Body based on Strategy & Style
    const body = this.composeBody({
      reportId,
      defectLabel,
      locationSection,
      routing,
      roadContext,
      hazards,
      strategyId,
      style,
      citizenObservations,
    });

    return {
      subject,
      body,
      style,
      strategy: strategyId,
      strategyReason,
      applicableStyles: applicableStyles || ['standard'],
      reportId,
      locationSection,
      evidenceSummary: `${count} visible ${count > 1 ? 'potholes' : 'pothole'} on road surface. Photographic evidence attached.`,
      actionRequested: 'Site inspection and remedial patchwork by the concerned department.',
      generatedAt: new Date().toISOString(),
      templateVersion: '2.0.0',
      isEdited: false,
    };
  }

  private composeSmartSubject(
    reportId: string,
    defectTitle: string,
    roadContext: RoadContext,
    strategyId: ComplaintStrategyId,
    style: ComplaintStyle
  ): string {
    const roadName = roadContext.roadName?.trim();

    if (style === 'priority_inspection') {
      if (roadName && roadContext.confidence !== 'unknown') {
        return `Road Safety Inspection Requested – ${roadName} – ${reportId}`;
      }
      return `Road Surface Damage Requiring Inspection – ${defectTitle} – ${reportId}`;
    }

    if (style === 'accessibility_focused' || strategyId === 'strategy_c_narrow_lane' || strategyId === 'strategy_e_pedestrian') {
      return `Road Damage Affecting Local Access – ${reportId}`;
    }

    if (roadName && roadContext.confidence !== 'unknown' && (strategyId === 'strategy_a_major_road' || strategyId === 'strategy_b_highway')) {
      return `Road Surface Damage Requiring Inspection – ${roadName} – ${reportId}`;
    }

    return `Road Damage Report – ${defectTitle} – ${reportId}`;
  }

  private composeBody(params: {
    reportId: string;
    defectLabel: string;
    locationSection: string;
    routing?: RouteResult | null;
    roadContext: RoadContext;
    hazards: HazardAssessment[];
    strategyId: ComplaintStrategyId;
    style: ComplaintStyle;
    citizenObservations?: CitizenObservations;
  }): string {
    const {
      reportId,
      defectLabel,
      locationSection,
      routing,
      roadContext,
      strategyId,
      style,
      citizenObservations,
    } = params;

    const authoritySalutation =
      routing && routing.status === 'routed' && routing.route?.authorityName
        ? `To: ${routing.route.authorityName} (Suggested Department)\n\nDear Sir/Madam,`
        : 'Dear Sir/Madam,';

    // ── Strategy A: Major Road / Arterial ──
    if (strategyId === 'strategy_a_major_road') {
      const roadText = roadContext.roadName && roadContext.confidence !== 'unknown'
        ? `along ${roadContext.roadName}`
        : 'at the coordinates specified below';
      const swerveNote = citizenObservations?.vehiclesSwerving
        ? '\nMotorists have been observed navigating around the damaged section to avoid tire impact.'
        : '';

      return `${authoritySalutation}

I would like to report visible road surface damage (${defectLabel}) ${roadText} at the following location:

Location:
${locationSection}

Evidence & Context:
The attached photograph shows visible pothole damage on the reported road section. Depending on its position and extent across the carriageway, the defect may affect normal vehicular movement.${swerveNote} Photographic evidence is attached for departmental verification.

Request for Action:
${style === 'priority_inspection'
  ? 'Given the traffic importance of this road section, I request that the concerned department conduct a prompt on-site inspection and schedule required remedial patchwork if within its maintenance jurisdiction.'
  : 'I request that the concerned department inspect the location and determine the appropriate repair action if this section falls within its jurisdiction, or forward the report to the responsible road authority.'}

RoadSense Report ID:
${reportId}

Thank you for your attention to this civic matter.

Regards,
Concerned Citizen / Commuter`;
    }

    // ── Strategy B: Highway / Expressway (ONLY if verified) ──
    if (strategyId === 'strategy_b_highway') {
      const highwayName = roadContext.roadName && roadContext.confidence !== 'unknown'
        ? roadContext.roadName
        : 'this highway corridor';

      return `${authoritySalutation}

I am reporting road surface deterioration (${defectLabel}) observed on ${highwayName} at the following coordinates:

Location:
${locationSection}

Evidence & Road Context:
The photograph documents visible road surface damage on a road classified by the available map source as a highway/expressway corridor. Given the customary higher transit speeds on this class of roadway, pavement depressions represent a concern for encountering vehicles. Photographic documentation is attached.

Request for Inspection:
I request a timely safety inspection and appropriate repair action by the responsible road authority. If this stretch falls outside the direct maintenance jurisdiction of your office, I kindly request that this notification be forwarded to the competent road-maintaining body.

RoadSense Report ID:
${reportId}

Thank you for prioritizing transit safety on this corridor.

Regards,
Concerned Highway Commuter`;
    }

    // ── Strategy C: Narrow Residential Lane ──
    if (strategyId === 'strategy_c_narrow_lane') {
      const pedNote = roadContext.hasPedestrianInfrastructure === false || citizenObservations?.pedestriansForcedAround
        ? ' The constrained road profile leaves limited room to safely avoid the damaged section without stepping into or impeding vehicular passage.'
        : '';

      return `${authoritySalutation}

I would like to bring to your attention road damage (${defectLabel}) situated on a narrow local street at the following location:

Location:
${locationSection}

Observations:
The photograph shows pothole damage on a narrow local road. Available context indicates that manoeuvring around the damaged section is constrained by the narrow carriageway profile.${pedNote} Photographic documentation is attached.

Request for Action:
Please inspect the location and determine whether repairs are required if the road falls within your maintenance responsibility.

RoadSense Report ID:
${reportId}

Thank you for supporting neighborhood accessibility and road maintenance.

Regards,
Local Resident / Concerned Citizen`;
    }

    // ── Strategy D: Heavy-Vehicle Exposure ──
    if (strategyId === 'strategy_d_heavy_vehicle') {
      return `${authoritySalutation}

I am registering a civic report regarding road surface damage (${defectLabel}) along a transit corridor frequented by heavy and commercial vehicles:

Location:
${locationSection}

Evidence & Road Condition:
The attached photograph confirms visible surface breakups on the road. Because this route accommodates regular freight or commercial vehicle traffic, repeated heavy axle loads can worsen surface breakups around the damaged section. Photographic documentation is attached for departmental review.

Request for Action:
Please assess whether the damaged section presents a hazard to vehicles using this corridor and determine appropriate surface repairs if the road falls within your maintenance responsibility.

RoadSense Report ID:
${reportId}

Thank you for maintaining local transit infrastructure.

Regards,
Concerned Citizen / Commuter`;
    }

    // ── Strategy E: Pedestrian Concern ──
    if (strategyId === 'strategy_e_pedestrian') {
      const pedDetour = citizenObservations?.pedestriansForcedAround
        ? ' Pedestrians navigating this section have been observed stepping onto the carriageway to avoid the surface defect.'
        : ' The damaged surface creates an uneven walking surface for pedestrians traversing this stretch.';

      return `${authoritySalutation}

I would like to report a road defect (${defectLabel}) affecting pedestrian access at the following location:

Location:
${locationSection}

Pedestrian Accessibility Concerns:
The attached photograph documents visible road damage at this location.${pedDetour} Photographic verification is attached.

Request for Redressal:
I request that the concerned department inspect the site and assess whether corrective action is needed to maintain safe pedestrian access if the road falls within your jurisdiction.

RoadSense Report ID:
${reportId}

Thank you for your attention to accessible pedestrian infrastructure.

Regards,
Concerned Citizen for Walkability`;
    }

    // ── Strategy F: Water-Covered Damage ──
    if (strategyId === 'strategy_f_water_obscured') {
      return `${authoritySalutation}

I would like to report road damage (${defectLabel}) where water accumulation has been observed on the carriageway:

Location:
${locationSection}

Field Evidence & Visibility Condition:
Water appears to cover or regularly pond over part of the damaged road surface at this location, which may make the full depth and extent of the defect difficult to assess visually from the photograph alone. Photographic proof has been recorded and attached.

Request for Site Inspection:
Because submerged pavement voids can be difficult for encountering motorists and two-wheelers to anticipate, an on-site inspection by the road maintenance division would help determine the required repair action and drainage clearance if within your jurisdiction.

RoadSense Report ID:
${reportId}

Thank you for addressing this drainage and road safety issue.

Regards,
Concerned Commuter`;
    }

    // ── Strategy G: Unclassified / Neutral Fallback ──
    return `${authoritySalutation}

I would like to report visible road damage in the form of ${defectLabel} at the following location:

Location:
${locationSection}

Evidence:
The attached photograph shows visible pothole damage on the road surface. Photographic evidence has been recorded and attached for departmental review.

Request for Review:
I kindly request that the concerned department review the location and take appropriate action if the road falls within its jurisdiction, or forward the report to the competent road-maintaining body.

RoadSense Report ID:
${reportId}

Thank you for your attention to this civic matter.

Regards,
Concerned Citizen`;
  }
}
