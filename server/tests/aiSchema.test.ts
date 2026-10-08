import { describe, it, expect } from 'vitest';
import {
  validateRoadAnalysisJson,
  SchemaValidationError,
} from '../src/services/aiSchema.js';

describe('AI Schema & Logical Invariant Validator', () => {
  const validPothole = {
    image_quality: 'acceptable',
    assessment: 'damaged',
    damage_type: 'pothole',
    severity: 'high',
    description: 'A distinct cavity in the asphalt pavement.',
    reason: 'Edge fractures and missing binder aggregate visible.',
  };

  it('accepts a strictly valid damaged analysis object', () => {
    const validated = validateRoadAnalysisJson(validPothole);
    expect(validated.assessment).toBe('damaged');
    expect(validated.damage_type).toBe('pothole');
    expect(validated.severity).toBe('high');
  });

  it('accepts a valid undamaged road analysis with null damage_type', () => {
    const undamaged = {
      image_quality: 'acceptable',
      assessment: 'undamaged',
      damage_type: null,
      severity: null,
      description: 'The visible road surface is intact.',
      reason: 'No depressions or cracking observed.',
    };
    const validated = validateRoadAnalysisJson(undamaged);
    expect(validated.assessment).toBe('undamaged');
    expect(validated.damage_type).toBeNull();
    expect(validated.severity).toBeNull();
  });

  it('accepts and strips markdown-wrapped JSON code blocks', () => {
    const wrapped = `\`\`\`json\n${JSON.stringify(validPothole)}\n\`\`\``;
    const validated = validateRoadAnalysisJson(wrapped);
    expect(validated.assessment).toBe('damaged');
  });

  it('rejects malformed non-JSON string', () => {
    expect(() => {
      validateRoadAnalysisJson('{"image_quality": "acceptable", BROKEN_JSON');
    }).toThrow(SchemaValidationError);
  });

  it('RULE 1: rejects undamaged assessment with non-null damage_type', () => {
    const contradictory = {
      ...validPothole,
      assessment: 'undamaged',
      damage_type: 'pothole',
    };
    expect(() => validateRoadAnalysisJson(contradictory)).toThrow(
      /Contradiction: Assessment is undamaged but damage_type was provided/
    );
  });

  it('RULE 2: rejects rejected image_quality with damaged assessment', () => {
    const contradictory = {
      ...validPothole,
      image_quality: 'rejected',
      assessment: 'damaged',
    };
    expect(() => validateRoadAnalysisJson(contradictory)).toThrow(
      /Contradiction: Image quality is rejected but assessment is damaged/
    );
  });

  it('RULE 3: normalizes review assessment severity to unknown', () => {
    const reviewSample = {
      image_quality: 'acceptable',
      assessment: 'review',
      damage_type: 'other',
      severity: 'high', // Should be normalized to 'unknown'
      description: 'Shadows obscure surface defect.',
      reason: 'Pavement condition cannot be verified.',
    };
    const validated = validateRoadAnalysisJson(reviewSample);
    expect(validated.severity).toBe('unknown');
  });

  it('RULE 4: rejects damaged assessment with null damage_type', () => {
    const invalidDamaged = {
      ...validPothole,
      assessment: 'damaged',
      damage_type: null,
    };
    expect(() => validateRoadAnalysisJson(invalidDamaged)).toThrow(
      /Contradiction: Assessment is damaged but damage_type is null/
    );
  });

  it('RULE 5: rejects hallucinated measurements in description or reason', () => {
    const withMeasurement = {
      ...validPothole,
      description: 'The pothole is 25 cm deep and 1.5 meters wide.',
    };
    expect(() => validateRoadAnalysisJson(withMeasurement)).toThrow(
      /Hallucination detected: AI invented physical depth\/width dimensions/
    );
  });

  it('RULE 7: rejects hallucinated GPS coordinates in description or reason', () => {
    const withGps = {
      ...validPothole,
      description: 'Defect located at lat: 30.7046, lon: 76.7179.',
    };
    expect(() => validateRoadAnalysisJson(withGps)).toThrow(
      /Hallucination detected: AI invented GPS coordinates/
    );
  });

  it('RULE 8: rejects hallucinated authority / municipal names', () => {
    const withAuthority = {
      ...validPothole,
      description: 'This is the responsibility of Municipal Corporation SAS Nagar.',
    };
    expect(() => validateRoadAnalysisJson(withAuthority)).toThrow(
      /Hallucination detected: AI invented municipal government authority/
    );
  });

  it('RULE 9: rejects hallucinated confidence scores or percentages', () => {
    const withConfidence = {
      ...validPothole,
      reason: 'Classification made with 98% confidence.',
    };
    expect(() => validateRoadAnalysisJson(withConfidence)).toThrow(
      /Hallucination detected: AI returned fake confidence score/
    );
  });

  it('rejects unexpected extra fields (strict schema mode)', () => {
    const withExtra = {
      ...validPothole,
      contractor: 'L&T',
    };
    expect(() => validateRoadAnalysisJson(withExtra)).toThrow(SchemaValidationError);
  });

  it('rejects invalid enum values', () => {
    const withInvalidEnum = {
      ...validPothole,
      damage_type: 'alien_meteor_strike',
    };
    expect(() => validateRoadAnalysisJson(withInvalidEnum)).toThrow(SchemaValidationError);
  });
});
