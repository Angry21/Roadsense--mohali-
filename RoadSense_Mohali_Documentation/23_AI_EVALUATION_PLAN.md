# AI Evaluation Plan

## 1. Goal

Measure actual performance rather than using generic claims.

---

# 2. Dataset

Create a small human-labelled dataset containing:
- pothole;
- surface breakup;
- rut/depression;
- failed patch;
- crack;
- clean road;
- non-road image;
- ambiguous image.

Minimum college target:
- 100 images if time allows;
- balanced as much as practical.

Record:
- image ID;
- source/license;
- label;
- subtype;
- severity if applicable;
- reviewer;
- review date.

---

# 3. Split

Use:
- 70% development;
- 15% validation;
- 15% held-out test.

Do not repeatedly tune the model using the held-out test set.

---

# 4. Metrics

For binary damage detection:
- precision;
- recall;
- F1;
- specificity if meaningful.

For damage category:
- per-class precision/recall;
- confusion matrix.

For severity:
- macro F1 or agreement measure.

---

# 5. Error analysis

For every false positive:
- why did model think damage existed?

For every false negative:
- what visual cue was missed?

Categorize:
- shadows;
- water;
- patch;
- cracks;
- road markings;
- vehicles;
- construction;
- low light;
- blur;
- perspective.

---

# 6. Reporting

Final report should state:

> On our held-out test set of N images, the system achieved X precision, Y recall and Z F1 for binary road-damage classification.

Never generalize this to all roads in Mohali.
