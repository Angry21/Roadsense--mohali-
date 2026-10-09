/**
 * Deterministic & Dynamic Civic Complaint Draft Generator.
 *
 * Implements:
 * - Generation of formal civic complaints based strictly on verified report evidence.
 * - 12 distinct civic formats/styles: Standard, Urgent Safety, Formal Petition, Commuter Damage,
 *   RWA & Residents, Monsoon & Drainage, Pedestrian Safety, Night Hazard, Freight & Logistics,
 *   Smart City Audit, Emergency Route, Rapid Dispatch.
 * - Modular dynamic variations per format (salutations, observation wording, claims, prayers, sign-offs).
 * - Zero robotic AI/YOLO implementation details in citizen-facing grievance.
 * - Preserves provenance, canonical Report ID, exact coordinates, and routing channel.
 */

import type {
  ComplaintDraft,
  ComplaintFormatType,
  DamageType,
  DamageSeverity,
  RouteResult,
} from './types/index.js';

export interface ComplaintFormatOption {
  id: ComplaintFormatType;
  label: string;
  description: string;
  badge: string;
  category?: 'core' | 'safety' | 'infrastructure' | 'specialized';
}

export const COMPLAINT_FORMATS: ComplaintFormatOption[] = [
  {
    id: 'standard',
    label: 'Standard Civic Grievance',
    description: 'Balanced, formal civic complaint for routine road surface deterioration.',
    badge: '🛡️ Standard',
    category: 'core',
  },
  {
    id: 'urgent_safety',
    label: 'Urgent Commuter Hazard',
    description: 'Emphasizes immediate accident risk, two-wheeler safety, and sudden traffic swerving.',
    badge: '⚠️ Urgent Safety',
    category: 'safety',
  },
  {
    id: 'formal_petition',
    label: 'Formal Engineering Petition',
    description: 'Detailed administrative request for engineering inspection and work order issuance.',
    badge: '🏛️ Formal Petition',
    category: 'infrastructure',
  },
  {
    id: 'commuter_damage',
    label: 'Vehicular Damage & Transit Claim',
    description: 'Highlights suspension/tire damage, traffic corridor delays, and ongoing road user impact.',
    badge: '🚗 Vehicle & Transit',
    category: 'core',
  },
  {
    id: 'resident_welfare',
    label: 'RWA & Neighborhood Safety Alert',
    description: 'Resident perspective highlighting school bus routes, elderly safety, and local living conditions.',
    badge: '🏡 RWA & Residents',
    category: 'specialized',
  },
  {
    id: 'monsoon_flood',
    label: 'Rainwater & Drainage Erosion Alert',
    description: 'Highlights waterlogging, hidden submerged craters, and accelerated monsoon base erosion.',
    badge: '🌧️ Monsoon & Drainage',
    category: 'infrastructure',
  },
  {
    id: 'senior_pedestrian',
    label: 'Pedestrian & Senior Walkability Notice',
    description: 'Focuses on pedestrian trip hazards, mobility accessibility, and pedestrian road diversion.',
    badge: '🚶 Pedestrian Safety',
    category: 'safety',
  },
  {
    id: 'night_hazard',
    label: 'Low-Visibility & Night Hazard Notice',
    description: 'Highlights unlit road sections, high-beam glare risks, and lack of warning reflectors.',
    badge: '🌙 Night Hazard',
    category: 'safety',
  },
  {
    id: 'commercial_transit',
    label: 'Freight & Logistics Corridor Claim',
    description: 'Emphasizes heavy vehicle transit disruption, axle pounding, and supply route delays.',
    badge: '🚛 Freight & Logistics',
    category: 'specialized',
  },
  {
    id: 'smart_city_audit',
    label: 'Smart City GIS & Public Audit Grievance',
    description: 'Invokes Right to Service, geo-tagged photographic audit trails, and municipal SLA timelines.',
    badge: '📊 Smart City Audit',
    category: 'infrastructure',
  },
  {
    id: 'emergency_corridor',
    label: 'Emergency Route & Ambulance Notice',
    description: 'Flags delays and severe jolts on critical hospital access and emergency response corridors.',
    badge: '🚑 Emergency Route',
    category: 'safety',
  },
  {
    id: 'concise_dispatch',
    label: 'Rapid Executive Action Dispatch',
    description: 'Crisp, structured bulleted summary for expedited triage and direct field squad dispatch.',
    badge: '⚡ Rapid Dispatch',
    category: 'core',
  },
];

export interface ComplaintGeneratorInput {
  reportId?: string;
  damageType?: DamageType | null;
  severity?: DamageSeverity | null;
  description?: string;
  location?: {
    latitude: number;
    longitude: number;
    accuracyMeters?: number;
  } | null;
  locationNote?: string;
  locationSource?: string;
  routing?: RouteResult | null;
  capturedAt?: string;
  detectionCount?: number;
  format?: ComplaintFormatType;
  variationIndex?: number;
}

/**
 * Format raw damage type enum into user-friendly title case.
 */
export function formatDamageType(damageType?: DamageType | null): string {
  if (!damageType) return 'Road Surface Defect';
  switch (damageType) {
    case 'pothole':
      return 'Pothole';
    case 'crack':
      return 'Road Surface Cracking';
    case 'surface_breakup':
      return 'Surface Breakup';
    case 'rut_or_depression':
      return 'Rut / Depression';
    case 'failed_patch':
      return 'Failed Road Patch';
    case 'other':
    default:
      return 'Road Surface Defect';
  }
}

/**
 * Format raw severity enum into capitalized text.
 */
export function formatSeverity(severity?: DamageSeverity | null): string {
  if (!severity || severity === 'unknown') return 'Unspecified';
  return severity.charAt(0).toUpperCase() + severity.slice(1);
}

/**
 * Build clean location text section.
 */
function buildLocationSection(location: ComplaintGeneratorInput['location'], locationNote?: string): string {
  if (location) {
    if (locationNote && locationNote.trim().length > 0) {
      return `${locationNote.trim()}\n\nCoordinates:\nLatitude: ${location.latitude.toFixed(6)}° N\nLongitude: ${location.longitude.toFixed(6)}° E`;
    }
    return `Latitude: ${location.latitude.toFixed(6)}° N\nLongitude: ${location.longitude.toFixed(6)}° E`;
  }
  if (locationNote && locationNote.trim().length > 0) {
    return `${locationNote.trim()}\n(Coordinates not available — captured without GPS)`;
  }
  return 'Coordinates: Not available (captured without GPS).';
}

/**
 * Generates a clean, natural, formal civic grievance based on actual report evidence.
 * Supports 12 selectable formats and rich modular permutations.
 */
export function generateComplaintDraft(input: ComplaintGeneratorInput): ComplaintDraft {
  const format: ComplaintFormatType = input.format || 'standard';
  const variation = input.variationIndex ?? 0;

  const damageTypeLabel =
    input.damageType === 'pothole' && input.detectionCount && input.detectionCount > 1
      ? 'Potholes'
      : formatDamageType(input.damageType);

  const subject = input.reportId
    ? `Road Damage Complaint – ${damageTypeLabel} – ${input.reportId}`
    : `Road Damage Complaint – ${damageTypeLabel}`;

  const locationSection = buildLocationSection(input.location, input.locationNote);

  // Evidence observation sentence
  let evidenceSentence = '';
  if (input.detectionCount && input.detectionCount > 1) {
    const multiEvidences = [
      'The submitted photograph shows multiple visible potholes and deterioration of the road surface. Photographic evidence has been attached for verification.',
      'Photographic evidence attached herewith clearly illustrates several concurrent road surface depressions and potholes across the carriageway.',
      'As visible in the attached photographic record, multiple distinct potholes and asphalt fractures have disrupted the road profile.',
    ];
    evidenceSentence = multiEvidences[variation % multiEvidences.length];
  } else if (input.damageType === 'pothole' || (input.detectionCount && input.detectionCount === 1)) {
    const singleEvidences = [
      'The submitted photograph shows a visible pothole and deterioration of the road surface. Photographic evidence has been attached for verification.',
      'The attached image verifies a defined pothole cavity and progressive structural crumbling of the bituminous layer.',
      'Photographic evidence attached indicates an active pothole defect interrupting the vehicular driving path.',
    ];
    evidenceSentence = singleEvidences[variation % singleEvidences.length];
  } else if (input.description && input.description.trim().length > 0 && !input.description.toLowerCase().includes('yolo')) {
    evidenceSentence = `${input.description.trim()} Photographic evidence has been attached for verification.`;
  } else {
    evidenceSentence = `The submitted photograph shows visible ${damageTypeLabel.toLowerCase()} on the road surface. Photographic evidence has been attached for verification.`;
  }

  const authorityLine =
    input.routing && input.routing.status === 'routed' && input.routing.route?.authorityName
      ? `To: ${input.routing.route.authorityName}\n\n`
      : '';

  const reportIdLine = input.reportId
    ? `\nRoadSense Report ID:\n${input.reportId}\n`
    : '';

  let body = '';

  // ─── Format 1: Standard Civic Grievance ─────────────────────────────────────
  if (format === 'standard') {
    const salutations = [
      'Dear Sir/Madam,',
      'To: The Grievance Officer,',
      'Respected Municipal Authorities,',
    ];
    const salutation = salutations[variation % salutations.length];

    const claimVariations = [
      'I kindly request that the concerned department review the location and take appropriate action if the road falls within its jurisdiction.',
      'I request that the competent road maintenance wing inspect the site and schedule necessary remedial patchwork at the earliest operational window.',
      'We urge the concerned authority to carry out an on-site physical review and initiate restorative patchwork to prevent further deterioration.',
    ];
    const claimSentence = claimVariations[variation % claimVariations.length];

    const signOffs = [
      'Concerned Citizen',
      'Concerned Local Resident',
      'Civic Road User',
    ];
    const signOff = signOffs[variation % signOffs.length];

    body = `${authorityLine}${salutation}

I would like to report visible road damage in the form of ${damageTypeLabel.toLowerCase()} at the following location:

Location:
${locationSection}

${evidenceSentence}

${claimSentence}
${reportIdLine}
Thank you for your attention to this matter.

Regards,
${signOff}`;
  }

  // ─── Format 2: Urgent Commuter Hazard Notice ───────────────────────────────
  else if (format === 'urgent_safety') {
    const salutations = [
      'Dear Sir/Madam / Road Safety Cell,',
      'To: The Road Safety & Maintenance Officer,',
      'Respected Authorities,',
    ];
    const salutation = salutations[variation % salutations.length];

    body = `${authorityLine}${salutation}

I am submitting an urgent civic alert regarding hazardous road deterioration in the form of ${damageTypeLabel.toLowerCase()} posing an immediate danger to commuters.

Location of Hazard:
${locationSection}

Evidence & Condition:
${evidenceSentence}

Safety Impact Claims:
1. Two-Wheeler Hazard: Surface breakdown and uneven depression create high risk of skid and loss of control, particularly in low visibility.
2. Commuter Collision Risk: Vehicles swerve abruptly into adjacent lanes to avoid deep cavities, creating risk of head-on or side-swipe collisions.
3. Rapid Weather Degradation: Daily vehicular stress and moisture intrusion are rapidly eroding the sub-base, turning this defect into a wider road crater.

Relief Requested:
I urge the department to conduct a prompt site inspection, place cautionary safety barricades if necessary, and execute emergency bituminous patchwork.
${reportIdLine}
Thank you for prioritizing public transit safety.

Regards,
Concerned Citizen & Daily Commuter`;
  }

  // ─── Format 3: Formal Engineering Petition ────────────────────────────────
  else if (format === 'formal_petition') {
    const salutations = [
      'Respected Executive Engineer / Maintenance Officer,',
      'Dear Municipal & Public Works Administration,',
      'To: The Competent Road Engineering Division,',
    ];
    const salutation = salutations[variation % salutations.length];

    body = `${authorityLine}${salutation}

SUBJECT: FORMAL CIVIC PETITION FOR ROAD SURFACE REPAIR & ENGINEERING INTERVENTION

I hereby submit this formal civic petition regarding severe asphalt deterioration and ${damageTypeLabel.toLowerCase()} observed along the carriageway.

Location:
${locationSection}

Factual & Photographic Evidence:
${evidenceSentence}

Administrative Claims & Grievance Particulars:
1. Preservation of Public Asset: Timely maintenance of municipal road surfaces is a fundamental civic obligation to protect public infrastructure investments.
2. Deterioration of Carriageway: Left untreated, surface breakups penetrate the bituminous layer, requiring extensive reconstruction rather than cost-effective patch leveling.
3. Public Inconvenience: Regular transit on this sector is heavily disrupted, resulting in traffic bottlenecks and commuter distress.

Prayer / Request for Administrative Action:
It is respectfully requested that:
(a) An engineering team from the road division carry out an on-site physical verification of the coordinates.
(b) A formal work order for hot/cold mix bituminous leveling be sanctioned.
(c) The road defect be rectified within established municipal citizen charter timelines.
${reportIdLine}
Thanking you in anticipation of prompt civic redressal.

Yours faithfully,
Concerned Citizen / Resident`;
  }

  // ─── Format 4: Vehicular Damage & Transit Claim ─────────────────────────────
  else if (format === 'commuter_damage') {
    const salutations = [
      'Dear Sir/Madam,',
      'To: The Municipal Road Maintenance Cell,',
      'Respected Grievance Redressal Officer,',
    ];
    const salutation = salutations[variation % salutations.length];

    body = `${authorityLine}${salutation}

I wish to register a formal grievance regarding visible road surface damage (${damageTypeLabel.toLowerCase()}) causing ongoing vehicular wear and commuter disruption.

Location:
${locationSection}

Damage Observations:
${evidenceSentence}

Transit & Vehicle Impact Claims:
1. Vehicular Suspension & Tire Damage: Motorists navigating this damaged stretch suffer severe impacts resulting in wheel rim bending, tire sidewall cuts, and premature suspension failure.
2. Traffic Bottlenecks: Sudden deceleration by drivers navigating this defect causes recurrent traffic congestion during peak hours.
3. Deterioration Escalation: Continued vehicular pounding is breaking up the adjacent asphalt, extending the damage footprint across the driving corridor.

Requested Action:
I kindly request that the concerned department review the location and take appropriate action if the road falls within its jurisdiction. Prompt asphalt leveling and patch restoration would prevent further damage to vehicles and restore smooth traffic flow.
${reportIdLine}
Thank you for your attention to this matter.

Regards,
Concerned Citizen / Daily Motorist`;
  }

  // ─── Format 5: RWA & Neighborhood Safety Alert ──────────────────────────────
  else if (format === 'resident_welfare') {
    const salutations = [
      'Dear Municipal Commissioner & Zonal Officer,',
      'To: The Municipal Ward & Civil Works Directorate,',
      'Respected Civic Redressal Desk & Area Ward Officer,',
    ];
    const salutation = salutations[variation % salutations.length];

    body = `${authorityLine}${salutation}

On behalf of local area residents and community commuters, I am registering a serious grievance regarding road surface deterioration (${damageTypeLabel.toLowerCase()}) within our residential sector.

Location:
${locationSection}

Photographic & Visual Record:
${evidenceSentence}

Neighborhood & Community Concerns:
1. School Bus & Transit Safety: This corridor is traversed daily by school buses, vans, and cyclists; deep road hollows create severe jolts and rollover hazards.
2. Airborne Dust & Gravel: Disintegrated road asphalt generates loose flying gravel and fugitive dust every time vehicles brake, deteriorating local living standards.
3. Pedestrian & Elder Exposure: Families, walking seniors, and evening pedestrians face constant danger from swerving traffic avoiding the damaged patch.

Community Prayer:
We request the area Junior Engineer and maintenance squad to carry out prompt leveling and asphalt resurfacing to restore safe transit for neighborhood residents.
${reportIdLine}
Thank you for safeguarding neighborhood livability.

Sincerely,
Concerned Sector Resident / RWA Member`;
  }

  // ─── Format 6: Rainwater & Drainage Erosion Alert ───────────────────────────
  else if (format === 'monsoon_flood') {
    const salutations = [
      'Dear Drainage & Road Maintenance Wing,',
      'To: The Monsoon Preparedness & Road Maintenance Cell,',
      'Respected Engineering Division (Drainage & Roads),',
    ];
    const salutation = salutations[variation % salutations.length];

    body = `${authorityLine}${salutation}

I am highlighting an urgent road drainage defect and active ${damageTypeLabel.toLowerCase()} where water accumulation is accelerating structural road failure.

Location:
${locationSection}

Visual Evidence:
${evidenceSentence}

Hydraulic & Pavement Impact Observations:
1. Hidden Underwater Hazards: During and after rainfall, stagnant water submerges the depression, converting it into an invisible trap for two-wheelers and small vehicles.
2. Sub-Base Liquefaction: Trapped surface runoff seeps under the cracked asphalt, washing away the underlying gravel base and triggering rapid crater expansion.
3. Pavement Edge Erosion: Continued splash erosion is loosening the curb alignment and spreading asphalt detachment across the lane width.

Requisition for Remedial Action:
Please deploy a drainage and road repair crew to clear standing moisture, seal water ingress cracks, and apply compact bitumen leveling before further rains wash away the subgrade.
${reportIdLine}
Thank you for addressing seasonal road erosion.

Regards,
Concerned Citizen & Commuter`;
  }

  // ─── Format 7: Pedestrian & Senior Walkability Notice ───────────────────────
  else if (format === 'senior_pedestrian') {
    const salutations = [
      'Dear Municipal Pedestrian Infrastructure Officer,',
      'To: The Urban Mobility & Accessibility Directorate,',
      'Respected Road Safety & Civic Amenity Cell,',
    ];
    const salutation = salutations[variation % salutations.length];

    body = `${authorityLine}${salutation}

I wish to bring to your immediate attention a severe pedestrian accessibility and walkability hazard caused by ${damageTypeLabel.toLowerCase()}.

Location:
${locationSection}

Evidence & Surface Condition:
${evidenceSentence}

Pedestrian Safety & Accessibility Issues:
1. Acute Tripping Hazard: Broken, jagged road margins and sudden surface drops pose an acute stumbling risk to senior citizens, morning walkers, and visually impaired persons.
2. Inaccessible Wheelchair / Stroller Path: The deteriorated carriageway forces wheelchairs, baby strollers, and walking aids onto active vehicular carriageways.
3. Traffic Diversion Danger: Pedestrians attempting to step around the damaged depression are forced directly into the trajectory of fast-moving vehicles.

Civic Request:
We urge the department to prioritize pedestrian safety by executing smooth asphalt leveling, flush curb restoration, and safe walkway clearance at this junction.
${reportIdLine}
Thank you for your commitment to accessible and walkable city infrastructure.

Regards,
Concerned Citizen for Urban Walkability`;
  }

  // ─── Format 8: Low-Visibility & Night Hazard Notice ─────────────────────────
  else if (format === 'night_hazard') {
    const salutations = [
      'Dear Streetlighting & Road Safety Directorate,',
      'To: Traffic Police & Municipal Maintenance Desk,',
      'Respected Highway & Urban Corridor Maintenance Cell,',
    ];
    const salutation = salutations[variation % salutations.length];

    body = `${authorityLine}${salutation}

URGENT NOTICE: SEVERE NIGHTTIME DRIVING HAZARD

I am reporting a dangerous road condition involving ${damageTypeLabel.toLowerCase()} that creates an extreme hazard during night hours and low-visibility conditions.

Location:
${locationSection}

Observed Hazard:
${evidenceSentence}

Night Transit Vulnerabilities:
1. Invisible Cavity: In the absence of reflective warning markings or high-intensity lighting, approaching drivers cannot detect the road depression until impact is unavoidable.
2. Blinding Glare Escalation: Oncoming headlight glare further obscures depth perception, causing motorists to plunge into the cavity at normal cruising speed.
3. Loss of Vehicle Control: Sudden violent wheel drops at night frequently result in loss of steering control and rollover accidents for two-wheelers.

Emergency Preventive Measures Requested:
We strongly request that the maintenance wing immediately install reflective warning markers or barricades at this location, followed by permanent asphalt restoration without delay.
${reportIdLine}
Thank you for your prompt intervention in preventing nocturnal road fatalities.

Regards,
Concerned Night Commuter`;
  }

  // ─── Format 9: Freight & Logistics Corridor Claim ───────────────────────────
  else if (format === 'commercial_transit') {
    const salutations = [
      'Dear Industrial Sector & Transit Roads Division,',
      'To: Regional Transport & Infrastructure Authority,',
      'Respected Public Works Department (Commercial Corridors),',
    ];
    const salutation = salutations[variation % salutations.length];

    body = `${authorityLine}${salutation}

SUBJECT: COMMERCIAL TRANSIT DISRUPTION & ROAD STRUCTURAL INTEGRITY NOTICE

I am lodging a formal notification regarding road surface degradation (${damageTypeLabel.toLowerCase()}) impeding commercial traffic and logistics flow.

Location:
${locationSection}

Field Observation & Photographic Record:
${evidenceSentence}

Commercial & Structural Concerns:
1. Freight & Axle Stress: Heavy transport vehicles and delivery trucks negotiating this defect transfer excessive dynamic loads to the surrounding pavement, expediting structural cratering.
2. Supply Chain & Transit Delays: Commercial vehicles are forced to slow down to a standstill, generating severe transit bottlenecks along this economic corridor.
3. Cargo Shifting & Vehicle Breakdown: Repeated heavy shocks risk cargo dislodgement, broken leaf springs, and unexpected mechanical breakdowns blocking transit lanes.

Administrative Request:
It is requested that the competent engineering authority evaluate the subgrade strength and deploy heavy-duty mastic/bituminous leveling suitable for commercial transit axle loads.
${reportIdLine}
Thank you for supporting resilient public commerce infrastructure.

Regards,
Commercial Road User & Logistics Transporter`;
  }

  // ─── Format 10: Smart City GIS & Public Audit Grievance ─────────────────────
  else if (format === 'smart_city_audit') {
    const salutations = [
      'Dear Smart City Mission Directorate / SAS Nagar,',
      'To: Municipal GIS & Public Works Grievance Cell,',
      'Respected Right to Service Commission & Civic Directorate,',
    ];
    const salutation = salutations[variation % salutations.length];

    body = `${authorityLine}${salutation}

GRIEVANCE FILING UNDER MUNICIPAL PUBLIC SERVICE STANDARDS & SMART CITY AUDIT

This grievance is logged with geo-spatial evidence regarding ${damageTypeLabel.toLowerCase()} for digital tracking and administrative audit.

Location & Spatial Coordinates:
${locationSection}

Digital Evidence Verification:
${evidenceSentence}

Service Charter & Public Audit Points:
1. Geo-Referenced Audit Trail: Precise spatial coordinates and photographic evidence provide complete provenance for transparent municipal SLA tracking.
2. Right to Safe Roads: Quality municipal road infrastructure is an enforceable citizen entitlement under the Punjab Right to Service delivery framework.
3. Asset Lifecycle Accountability: Prompt rectification of early-stage asphalt damage prevents costly capital expenditure reconstruction from municipal public funds.

Public Action Mandate:
It is requested that this digital record be indexed in the municipal asset management database, assigned an official tracking ticket, and resolved within standard statutory turnaround times.
${reportIdLine}
Anticipating transparent and accountable civic redressal.

Respectfully submitted,
Citizen Auditor & Resident`;
  }

  // ─── Format 11: Emergency Route & Ambulance Notice ──────────────────────────
  else if (format === 'emergency_corridor') {
    const salutations = [
      'Dear Emergency Transit & Public Health Access Directorate,',
      'To: Urban Road Maintenance & Traffic Coordination Desk,',
      'Respected Municipal Commissioner & Hospital Transit Liaison Cell,',
    ];
    const salutation = salutations[variation % salutations.length];

    body = `${authorityLine}${salutation}

CRITICAL CIVIC ALERT: ROAD OBSTRUCTION ON EMERGENCY & HOSPITAL TRANSIT CORRIDOR

I am submitting an urgent communication regarding severe road damage (${damageTypeLabel.toLowerCase()}) located along a vital emergency medical transit corridor.

Location:
${locationSection}

Condition & Visual Record:
${evidenceSentence}

Emergency Response Hazards:
1. Ambulance Transit Delays: Emergency response vehicles and ambulances must drastically brake or maneuver evasively, losing vital minutes during critical patient transfers.
2. Patient Trauma Risk: Severe shocks and violent jolts caused by uneven road depressions can aggravate patient injuries and disrupt onboard medical procedures.
3. Emergency Vehicle Damage: First-responder vehicles suffer wheel and suspension strain, risking breakdown during life-saving emergency dispatches.

Action Requested:
We urgently request the municipal road department to treat this defect with emergency priority and execute immediate patch leveling to guarantee uninterrupted medical transit.
${reportIdLine}
Thank you for safeguarding critical emergency routes.

Urgent regards,
Concerned Citizen & Healthcare Supporter`;
  }

  // ─── Format 12: Rapid Executive Action Dispatch ─────────────────────────────
  else if (format === 'concise_dispatch') {
    const salutations = [
      'ATTN: Road Maintenance Desk — Rapid Action Summary',
      'RAPID FIELD ACTION DISPATCH — Civic Road Maintenance',
      'EXECUTIVE SUMMARY: Road Defect Redressal',
    ];
    const salutation = salutations[variation % salutations.length];

    body = `${authorityLine}${salutation}

• ISSUE: ${damageTypeLabel} (Surface Deterioration)
• LOCATION:
${locationSection}

• EVIDENCE:
${evidenceSentence}

• COMMUTER IMPACT: Active traffic hazard, risk of vehicular damage, and localized transit slowdown.
• ACTION REQUIRED: Field squad dispatch for bituminous leveling and surface restoration.
${reportIdLine}
Submitted via RoadSense Civic Network.`;
  }

  const resolvedLocationNote =
    input.locationNote ||
    (input.location
      ? `${input.location.latitude.toFixed(6)}°, ${input.location.longitude.toFixed(6)}°`
      : 'No GPS coordinates attached');

  return {
    subject,
    body,
    locationNote: resolvedLocationNote,
    generatedAt: new Date().toISOString(),
    generatedByAI: true,
    templateVersion: '1.0.0',
    isEdited: false,
    format,
  };
}
