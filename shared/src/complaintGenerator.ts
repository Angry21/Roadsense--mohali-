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
  routing?: RouteResult | null;
  capturedAt?: string;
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
 * Generates a clean, factual, reviewable complaint draft.
 */
export function generateComplaintDraft(input: ComplaintGeneratorInput): ComplaintDraft {
  const damageTypeLabel = formatDamageType(input.damageType);
  const severityLabel = formatSeverity(input.severity);

  const subject = `Road Damage Complaint – ${damageTypeLabel}`;

  const locationSection = input.location
    ? `Latitude: ${input.location.latitude.toFixed(6)}° N
Longitude: ${input.location.longitude.toFixed(6)}° E
Estimated Accuracy: ±${Math.round(input.location.accuracyMeters ?? 0)} metres${
        input.locationNote ? `\nLandmark / Location Note: ${input.locationNote}` : ''
      }`
    : `Coordinates: Not available (captured without GPS).${
        input.locationNote ? `\nLandmark / Location Note: ${input.locationNote}` : ''
      }`;

  const descriptionSection =
    input.description && input.description.trim().length > 0
      ? input.description.trim()
      : `Visible ${damageTypeLabel.toLowerCase()} observed on road surface.`;

  const destinationLine =
    input.routing && input.routing.status === 'routed' && input.routing.route?.authorityName
      ? `To: Grievance Officer, ${input.routing.route.authorityName}\n\n`
      : 'To: Grievance Officer / Road Maintenance Cell\n\n';

  const reportIdLine = input.reportId ? `\nReport ID / RoadSense Reference:\n${input.reportId}\n` : '';

  const body = `${destinationLine}Dear Sir/Madam,

I would like to report visible road damage observed at the following location:

Issue:
${damageTypeLabel}

Severity:
${severityLabel}

Location:
${locationSection}

Observed Details:
${descriptionSection}

I have documented this issue with photographic evidence. Kindly review the location and take appropriate maintenance action if this road falls within your jurisdiction.
${reportIdLine}
Regards,
Concerned Citizen`;

  const resolvedLocationNote =
    input.locationNote ||
    (input.location
      ? `${input.location.latitude.toFixed(6)}, ${input.location.longitude.toFixed(6)} (±${Math.round(
          input.location.accuracyMeters ?? 0
        )}m)`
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
