# AI Vision Specification

## 1. Purpose

The AI answers one narrow question:

> Does this full-frame photograph show reportable road-surface damage, and if so, what type and severity appears visible?

It does not decide:
- government ownership;
- legal liability;
- contractor;
- complaint authority;
- warranty;
- repair deadline.

---

# 2. Full-frame rule

The exact camera frame must be analysed.

Allowed:
- EXIF orientation correction;
- safe resolution downscaling;
- compression needed for transport.

Forbidden:
- crop;
- road-only ROI;
- centre crop;
- object crop;
- masking;
- tiling;
- manual extraction of a suspected pothole.

---

# 3. Output schema

```json
{
  "image_quality": "acceptable",
  "assessment": "damaged",
  "damage_type": "pothole",
  "severity": "high",
  "description": "A visible cavity and broken pavement are present on the road surface.",
  "reason": "The image shows a distinct road-surface depression with damaged edges."
}
```

Enums:

`image_quality`
- `acceptable`
- `rejected`

`assessment`
- `damaged`
- `undamaged`
- `review`

`damage_type`
- `pothole`
- `surface_breakup`
- `rut_or_depression`
- `failed_patch`
- `crack`
- `other`
- `null`

`severity`
- `low`
- `medium`
- `high`
- `unknown`

---

# 4. JSON invariants

1. If `assessment = undamaged`, `damage_type = null`.
2. If `image_quality = rejected`, assessment must be `review` or `undamaged`; never confidently `damaged`.
3. If evidence is ambiguous, use `review`.
4. Do not invent measurements.
5. Do not invent road names.
6. Do not infer location from visual landmarks.
7. Do not invent confidence scores.
8. Description must describe visible evidence.
9. Reason must explain the classification.
10. Output must contain no markdown.

---

# 5. Recommended system prompt

```text
You are the RoadSense road-damage vision classifier.

Analyse exactly the complete supplied image.

Your task is limited to visible road-surface condition.

Determine:
1. whether the image is usable;
2. whether reportable road damage is visibly present;
3. the most appropriate damage category;
4. an evidence-based severity;
5. a short factual description;
6. a short reason.

Do not infer GPS, road ownership, government authority, contractor, tender,
legal liability, repair responsibility, or any fact that is not visible.

Do not invent dimensions or confidence percentages.

If the evidence is ambiguous, return review.

A road-edge defect may count when the damaged surface is part of the road.
Damage exclusively to a building, footpath, drain, utility object, wall,
vehicle, tree, or other non-road object is not road-surface damage.

Return only the requested JSON object.
```

---

# 6. User prompt

The server should attach the image and a short instruction:

```text
Classify this road image using the RoadSense schema.
Use only visible evidence.
Do not guess missing information.
```

---

# 7. Server-side validation

Use a strict schema validator.

Reject:
- unknown enum;
- missing required field;
- wrong type;
- extra unexpected fields if strict mode is enabled;
- absurdly long strings;
- invalid combinations.

---

# 8. Normalization

Do not “repair” hallucinated data with another LLM.

Example:
- `damage_type = potholes` → normalize only if deterministic mapping exists.
- `severity = severe` → map to `high` only if explicit mapping is defined.
- `confidence = 0.97` → ignore/reject because confidence is not in schema.

---

# 9. Retry policy

Retry only for:
- network timeout;
- transient provider failure;
- rate limit where retry-after exists.

Do not retry indefinitely.

Suggested:
- max 2 attempts;
- exponential delay;
- request timeout configured centrally.

---

# 10. AI failure states

`AI_TIMEOUT`
`AI_PROVIDER_UNAVAILABLE`
`AI_INVALID_JSON`
`AI_SCHEMA_REJECTED`
`AI_IMAGE_REJECTED`
`AI_CONTENT_UNCLEAR`

All must produce a human-readable recovery path.

---

# 11. AI evaluation

Before claiming quality:
- create a human-labelled dataset;
- blind the evaluator to model output;
- measure TP, FP, FN, TN;
- calculate precision and recall;
- calculate F1;
- create confusion matrix for damage types;
- report sample size;
- report dataset limitations.

Never write:
> “The model is 95% accurate”

unless measured on a defined test set.
