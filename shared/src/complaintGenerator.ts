/**
 * Deterministic & Dynamic Civic Complaint Draft Generator.
 *
 * Implements:
 * - Generation of formal civic complaints based strictly on verified report evidence.
 * - Multi-format dynamic generation: Standard, Urgent Safety, Formal Petition, Commuter Damage.
 * - Combinatorial mix-and-match of formal claims: public safety, vehicle wear, weather escalation, inspection prayer.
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
}

export const COMPLAINT_FORMATS: ComplaintFormatOption[] = [
  {
    id: 'standard',
    label: 'Standard Civic Grievance',
    description: 'Balanced, formal civic complaint for routine road surface deterioration.',
    badge: '🛡️ Standard',
  },
  {
    id: 'urgent_safety',
    label: 'Urgent Commuter Hazard',
    description: 'Emphasizes immediate accident risk, two-wheeler safety, and sudden traffic swerving.',
    badge: '⚠️ Urgent Safety',
  },
  {
    id: 'formal_petition',
    label: 'Formal Engineering Petition',
    description: 'Detailed administrative request for engineering inspection and work order issuance.',
    badge: '🏛️ Formal Petition',
  },
  {
    id: 'commuter_damage',
    label: 'Vehicular Damage & Transit Claim',
    description: 'Highlights suspension/tire damage, traffic corridor delays, and ongoing road user impact.',
    badge: '🚗 Vehicle & Transit',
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
 * Supports multiple dynamic formats and claim variations.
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
    evidenceSentence =
      'The submitted photograph shows multiple visible potholes and deterioration of the road surface. Photographic evidence has been attached for verification.';
  } else if (input.damageType === 'pothole' || (input.detectionCount && input.detectionCount === 1)) {
    evidenceSentence =
      'The submitted photograph shows a visible pothole and deterioration of the road surface. Photographic evidence has been attached for verification.';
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
    const claimVariations = [
      'I kindly request that the concerned department review the location and take appropriate action if the road falls within its jurisdiction.',
      'I request that the competent road maintenance wing inspect the site and schedule necessary remedial patchwork at the earliest operational window.',
      'We urge the concerned authority to carry out an on-site physical review and initiate restorative patchwork to prevent further deterioration.',
    ];
    const claimSentence = claimVariations[variation % claimVariations.length];

    body = `${authorityLine}Dear Sir/Madam,

I would like to report visible road damage in the form of ${damageTypeLabel.toLowerCase()} at the following location:

Location:
${locationSection}

${evidenceSentence}

${claimSentence}
${reportIdLine}
Thank you for your attention to this matter.

Regards,
Concerned Citizen`;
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
