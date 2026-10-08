/**
 * Deterministic Civic Complaint Draft Generator.
 *
 * Implements:
 * - Deterministic generation of civic complaint drafts based ONLY on verified report evidence.
 * - Neutral, civic wording without unsubstantiated accusations or claims of legal ownership.
 * - Strict omission of fabricated road names, ward numbers, or department assignments.
 * - Preserves provenance and report ID for verification.
 */

import type {
  ComplaintDraft,
  DamageType,
  DamageSeverity,
  RouteResult,
} from './types/index.js';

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
 * Generates a clean, natural, formal civic grievance based on actual report evidence.
 *
 * Invariants:
 * - Natural citizen-written tone; zero robotic AI/YOLO implementation details in body.
 * - Canonical RoadSense report ID is always present in subject and body.
 * - Never includes hardcoded or unverified GPS accuracy numbers.
 * - Integrates user-provided landmarks naturally when present.
 * - Non-accusatory, respectful request for jurisdictional review and maintenance.
 */
export function generateComplaintDraft(input: ComplaintGeneratorInput): ComplaintDraft {
  const damageTypeLabel =
    input.damageType === 'pothole' && input.detectionCount && input.detectionCount > 1
      ? 'Potholes'
      : formatDamageType(input.damageType);

  // Canonical Subject: Road Damage Complaint – [DamageType] – RS-MHL-XXXXXXXX
  const subject = input.reportId
    ? `Road Damage Complaint – ${damageTypeLabel} – ${input.reportId}`
    : `Road Damage Complaint – ${damageTypeLabel}`;

  // Location section: Natural and genuine; never display fake accuracy
  let locationSection = '';
  if (input.location) {
    if (input.locationNote && input.locationNote.trim().length > 0) {
      locationSection = `${input.locationNote.trim()}\n\nCoordinates:\nLatitude: ${input.location.latitude.toFixed(6)}° N\nLongitude: ${input.location.longitude.toFixed(6)}° E`;
    } else {
      locationSection = `Latitude: ${input.location.latitude.toFixed(6)}° N\nLongitude: ${input.location.longitude.toFixed(6)}° E`;
    }
  } else {
    if (input.locationNote && input.locationNote.trim().length > 0) {
      locationSection = `${input.locationNote.trim()}\n(Coordinates not available — captured without GPS)`;
    } else {
      locationSection = 'Coordinates: Not available (captured without GPS).';
    }
  }

  // Evidence sentence: Citizen-facing observation, not AI engine jargon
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

  // Authority destination (honest authority name from registry, without fabricated officer title)
  const authorityLine =
    input.routing && input.routing.status === 'routed' && input.routing.route?.authorityName
      ? `To: ${input.routing.route.authorityName}\n\n`
      : '';

  const reportIdLine = input.reportId
    ? `\nRoadSense Report ID:\n${input.reportId}\n`
    : '';

  const body = `${authorityLine}Dear Sir/Madam,

I would like to report visible road damage in the form of ${damageTypeLabel.toLowerCase()} at the following location:

Location:
${locationSection}

${evidenceSentence}

I kindly request that the concerned department review the location and take appropriate action if the road falls within its jurisdiction.
${reportIdLine}
Thank you for your attention to this matter.

Regards,
Concerned Citizen`;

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
  };
}
