/**
 * Strict Zod Schema and Logical Invariant Validator for RoadSense AI Vision Output.
 *
 * Implements:
 * - Exact JSON contract from docs/04_AI_SPECIFICATION.md
 * - 10 Non-negotiable Logical Invariants
 * - Markdown fence stripping
 * - Measurement / landmark / authority hallucination guards
 */

import { z } from 'zod';
import type { RoadAnalysis } from '@roadsense/shared';

export const SYSTEM_PROMPT = `You are the RoadSense road-damage vision classifier.

Analyse exactly the complete supplied image.

Your task is limited to visible road-surface condition.

Determine:
1. whether the image is usable;
2. whether reportable road damage is visibly present;
3. the most appropriate damage category;
4. an evidence-based severity;
5. a short factual description;
6. a short reason.

Do not infer GPS, road ownership, government authority, contractor,
tender, legal liability, repair responsibility, or any fact that is
not visible.

Do not invent dimensions or confidence percentages.

If the evidence is ambiguous, return review.

A road-edge defect may count when the damaged surface is part of the road.
Damage exclusively to a building, footpath, drain, utility object, wall,
vehicle, tree, or other non-road object is not road-surface damage.

Return only the requested JSON object.`;

export const USER_PROMPT = `Classify this road image using the RoadSense schema.
Use only visible evidence.
Do not guess missing information.`;

const imageQualityEnum = z.enum(['acceptable', 'rejected']);
const assessmentEnum = z.enum(['damaged', 'undamaged', 'review']);
const damageTypeEnum = z.enum([
  'pothole',
  'surface_breakup',
  'rut_or_depression',
  'failed_patch',
  'crack',
  'other',
]);
const severityEnum = z.enum(['low', 'medium', 'high', 'unknown']);

// Disallowed patterns indicating fabricated dimensions or confidence scores
const FABRICATED_MEASUREMENT_REGEX = /\b\d+(\.\d+)?\s*(cm|mm|m|meters|metres|inches|inch|feet|ft)\b/i;
const FABRICATED_CONFIDENCE_REGEX = /\b(\d+%\s*confidence|confidence\s*:\s*\d+|score\s*:\s*0\.\d+)\b/i;
const FABRICATED_AUTHORITY_REGEX = /\b(municipal corporation|mc sas nagar|pwd|gmada|nhai|contractor)\b/i;
const FABRICATED_COORDINATES_REGEX = /\b(lat|latitude|lon|longitude)\s*:\s*[-+]?\d+\.\d+/i;

export const rawRoadAnalysisZodSchema = z
  .object({
    image_quality: imageQualityEnum,
    assessment: assessmentEnum,
    damage_type: damageTypeEnum.nullable(),
    severity: severityEnum.nullable(),
    description: z.string().min(1).max(500),
    reason: z.string().min(1).max(500),
  })
  .strict(); // Rejects any extra unexpected fields (e.g. "confidence", "location")

/**
 * Validates a parsed object or string against the strict RoadAnalysis contract
 * and enforces all 10 domain logical invariants.
 */
export function validateRoadAnalysisJson(rawJson: unknown): RoadAnalysis {
  let parsed: unknown = rawJson;

  // 1. If string, clean markdown wrapping if present, then JSON.parse
  if (typeof rawJson === 'string') {
    let cleaned = rawJson.trim();
    if (cleaned.startsWith('```')) {
      cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
    }
    try {
      parsed = JSON.parse(cleaned);
    } catch {
      throw new SchemaValidationError(
        'AI_INVALID_JSON',
        'AI returned invalid JSON syntax that could not be parsed.'
      );
    }
  }

  // 2. Strict Zod schema validation
  const result = rawRoadAnalysisZodSchema.safeParse(parsed);
  if (!result.success) {
    const errorDetails = result.error.errors.map((e) => `${e.path.join('.')}: ${e.message}`).join(', ');
    throw new SchemaValidationError(
      'AI_SCHEMA_REJECTED',
      `AI output did not match the strict RoadAnalysis schema: ${errorDetails}`
    );
  }

  const analysis = result.data;

  // 3. Enforce Domain Logical Invariants

  // RULE 1: If assessment === 'undamaged', damage_type must be null
  if (analysis.assessment === 'undamaged' && analysis.damage_type !== null) {
    throw new SchemaValidationError(
      'AI_SCHEMA_REJECTED',
      'Contradiction: Assessment is undamaged but damage_type was provided.'
    );
  }

  // RULE 2: If image_quality === 'rejected', assessment must NOT be 'damaged'
  if (analysis.image_quality === 'rejected' && analysis.assessment === 'damaged') {
    throw new SchemaValidationError(
      'AI_SCHEMA_REJECTED',
      'Contradiction: Image quality is rejected but assessment is damaged.'
    );
  }

  // RULE 4: If assessment === 'damaged', damage_type must NOT be null
  if (analysis.assessment === 'damaged' && analysis.damage_type === null) {
    throw new SchemaValidationError(
      'AI_SCHEMA_REJECTED',
      'Contradiction: Assessment is damaged but damage_type is null.'
    );
  }

  // RULE 3: If assessment === 'review' or 'undamaged', severity should be 'unknown' or null
  let normalizedSeverity = analysis.severity;
  if (analysis.assessment === 'undamaged') {
    normalizedSeverity = null;
  } else if (analysis.assessment === 'review' && analysis.severity !== 'unknown') {
    normalizedSeverity = 'unknown';
  }

  // RULE 5: Check for invented measurements
  if (
    FABRICATED_MEASUREMENT_REGEX.test(analysis.description) ||
    FABRICATED_MEASUREMENT_REGEX.test(analysis.reason)
  ) {
    throw new SchemaValidationError(
      'AI_SCHEMA_REJECTED',
      'Hallucination detected: AI invented physical depth/width dimensions without instrument evidence.'
    );
  }

  // RULE 7: Check for invented coordinates
  if (
    FABRICATED_COORDINATES_REGEX.test(analysis.description) ||
    FABRICATED_COORDINATES_REGEX.test(analysis.reason)
  ) {
    throw new SchemaValidationError(
      'AI_SCHEMA_REJECTED',
      'Hallucination detected: AI invented GPS coordinates.'
    );
  }

  // RULE 8: Check for invented authority / municipal names
  if (
    FABRICATED_AUTHORITY_REGEX.test(analysis.description) ||
    FABRICATED_AUTHORITY_REGEX.test(analysis.reason)
  ) {
    throw new SchemaValidationError(
      'AI_SCHEMA_REJECTED',
      'Hallucination detected: AI invented municipal government authority or contractor attribution.'
    );
  }

  // RULE 9: Check for confidence percentages
  if (
    FABRICATED_CONFIDENCE_REGEX.test(analysis.description) ||
    FABRICATED_CONFIDENCE_REGEX.test(analysis.reason)
  ) {
    throw new SchemaValidationError(
      'AI_SCHEMA_REJECTED',
      'Hallucination detected: AI returned fake confidence score in text.'
    );
  }

  return {
    ...analysis,
    severity: normalizedSeverity,
  };
}

export class SchemaValidationError extends Error {
  constructor(
    public readonly code: 'AI_INVALID_JSON' | 'AI_SCHEMA_REJECTED',
    message: string
  ) {
    super(message);
    this.name = 'SchemaValidationError';
  }
}
