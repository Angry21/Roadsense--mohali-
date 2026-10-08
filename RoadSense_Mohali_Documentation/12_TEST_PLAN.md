# Complete Test Plan

## 1. Test layers

1. Unit
2. Integration
3. API contract
4. AI schema
5. Routing
6. Database
7. E2E
8. Security
9. Accessibility
10. Manual demo

---

# 2. AI tests

### AI-001 valid pothole
Expected:
`damaged / pothole`

### AI-002 clean road
Expected:
`undamaged`

### AI-003 blurry image
Expected:
`rejected` or `review`

### AI-004 unrelated image
Expected:
not damaged

### AI-005 drain-only defect
Expected:
not road damage or review

### AI-006 malformed provider response
Expected:
API error, never crash

### AI-007 missing field
Expected:
schema rejection

### AI-008 extra malicious text
Expected:
schema remains valid; no prompt execution

---

# 3. Routing tests

### RT-001 Mohali coordinate
Expected:
supported route

### RT-002 outside supported area
Expected:
unrouted

### RT-003 invalid latitude
Expected:
400

### RT-004 invalid longitude
Expected:
400

### RT-005 missing registry
Expected:
unrouted

### RT-006 expired source
Expected:
warning/fail-closed depending policy

---

# 4. Duplicate & Persistence Tests (Milestone 5)

### DUP-001 same damage type within 30 metres (e.g. 15m) within 30 days
Expected: `isPossibleDuplicate: true`, matched report ID returned.

### DUP-002 same damage type >30 metres away (e.g. 45m, 500m)
Expected: `isPossibleDuplicate: false`.

### DUP-003 different damage type at exact same coordinates
Expected: `isPossibleDuplicate: false` (different damage types are distinct issues).

### DUP-004 report older than 30 days (e.g. 35 days ago) within 30 metres
Expected: `isPossibleDuplicate: false`.

### DUP-005 cancelled old report within 30 metres
Expected: `isPossibleDuplicate: false` (`cancelled` reports do not block new reports).

### DUP-006 resolved/closed old report (`reference_recorded`) within 30 metres
Expected: `isPossibleDuplicate: false` (closed reports do not block new reports).

### DUP-007 exact 30.0 metre boundary
Expected: `isPossibleDuplicate: true` (inclusive boundary).

### DUP-008 missing location coordinates or missing damage type
Expected: `isPossibleDuplicate: false` with explanatory skip reason.

### DUP-009 self-report exclusion during re-evaluation
Expected: candidate does not match itself (`reportId !== excludeReportId`).

### DUP-010 terminology invariant
Expected: explanation strictly contains "Possible duplicate" or "Potential duplicate", never "Confirmed duplicate".

### M5-SCHEMA-001 GeoJSON coordinate order
Expected: GeoJSON Point coordinates strictly stored in `[longitude, latitude]` order.

### M5-SCHEMA-002 2dsphere index & format validation
Expected: 2dsphere index active, reportId format matches `^RS-MHL-[A-Za-z0-9-]+$`.

### M5-ISOLATION-001 installation history isolation
Expected: reports created under installation A are never visible to installation B.

### M5-SECURITY-001 client-supplied persistence override rejection
Expected: client-supplied reportId, duplicate result, and timestamps are strictly ignored and generated server-side.

### M5-RESILIENCE-001 database connection failure
Expected: returns `503 DB_UNAVAILABLE` fail-closed with sanitized message and request ID; does not hang.

---

# 5. Complaint tests (Verified in M6)

### CMP-001 deterministic civic draft generation
- Generates factual, neutral complaint draft based solely on verified report evidence.
- Strictly avoids legal ownership claims, accusations, or fabricated department assignments.

### CMP-002 damage type and severity formatting
- Maps `pothole`, `surface_breakup`, `rut_or_depression`, `failed_patch`, `crack`, `other` to clean title-case labels.
- Formats severity into capitalized text.

### CMP-003 unrouted & missing GPS handling
- Generates neutral statewide grievance draft for unrouted reports, referencing Punjab LG Helpline (1800-1800-0172) / mSewa.

### CMP-004 client ComplaintPage interactions
- Displays generated draft subject and body.
- Allows user editing with "Customized" badge.
- Reset button restores original generated draft.
- Copy button copies full text to clipboard with feedback.
- Non-empty subject and body validation before continuing.

---

# 6. Submission & Handoff tests (Verified in M6)

### SUB-001 official channel opening invariant
- Opening portal, email, or helpline transitions status to `handoff_opened`.
- Strictly does NOT transition to `submitted_by_user`.

### SUB-002 user-confirmed submission
- Citizen clicks "Yes, I submitted it" to transition status to `submitted_by_user`.
- Records `submissionConfirmedByUser: true`, `submittedAt`, and `submissionMethod`.

### SUB-003 official reference ID recording
- Citizen enters external reference ID on ReferencePage.
- Status transitions to `reference_recorded`.
- Persists `referenceId` and `referenceRecordedAt`.

### SUB-004 skip reference ID recording
- Citizen can skip reference recording without error, maintaining `submitted_by_user` status and navigating to history.

### PATCH-001 to PATCH-005 server endpoint tests
- Mutation allowlisting: only status, complaint, and submission are updated.
- Rejection of client overrides for reportId, createdAt, ai, routing, duplicate.
- Rejection of invalid lifecycle transitions via `canTransition`.
- Rejection of cross-installation mutations (404 REPORT_NOT_FOUND).
- Fail-closed error handling (503 DB_UNAVAILABLE) when database is unreachable.

---

# 7. Security tests

- API key absent from JS bundle.
- Oversized upload rejected.
- Invalid MIME rejected.
- HTML escaped.
- No stack trace exposed.
- Rate limiting works.
- Unauthorized report access blocked where applicable.

---

# 8. E2E happy path

1. Open app.
2. Capture image.
3. Allow GPS.
4. Analyse.
5. Accept result.
6. Route.
7. Duplicate check.
8. Generate complaint.
9. Edit complaint.
10. Open official channel.
11. Confirm submission.
12. Enter reference ID.
13. Verify history.

---

# 9. E2E failure paths

- camera denied;
- location denied;
- AI timeout;
- AI malformed response;
- route unavailable;
- duplicate detected;
- official portal unavailable;
- database unavailable.

---

# 10. Regression gate

A release cannot be called MVP-complete if:
- any critical E2E test fails;
- routing guesses an authority;
- AI output bypasses validation;
- automatic submission exists;
- secrets are exposed.
