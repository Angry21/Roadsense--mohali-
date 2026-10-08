# RoadSense – Product Requirements Document

## 1. Product vision

RoadSense reduces the effort required for a citizen to report road damage.

The citizen should not have to:
- understand which authority to contact;
- write a formal complaint from scratch;
- describe the defect technically;
- manually copy GPS coordinates;
- repeatedly enter the same information.

RoadSense should do those preparation tasks while keeping the citizen in control of the actual submission.

---

# 2. Problem statement

Road damage is easy to observe but inconvenient to report correctly. A person may know that a road is damaged but not know:
- how to describe the defect;
- which official channel applies;
- what location evidence to include;
- what information makes a complaint actionable.

The system therefore converts a simple road photograph into a structured, reviewable complaint.

---

# 3. Target user

Primary user:
- resident/student/citizen in Mohali;
- has a smartphone/browser;
- can provide a road image;
- can allow location access or manually confirm location.

Secondary user:
- project evaluator/teacher;
- uses demo mode to inspect the complete workflow.

---

# 4. MVP scope

## Included

1. Home page
2. Camera capture
3. Image upload
4. Full-frame preview
5. GPS acquisition
6. AI road-damage analysis
7. Damage classification
8. Severity classification
9. Explanation
10. Mohali-area validation
11. Official-channel selection/routing
12. Duplicate report check
13. Complaint generation
14. Complaint preview/edit
15. Official channel handoff
16. Manual reference ID entry
17. Local report history
18. Report status
19. Error/recovery states
20. Basic admin-free source registry

---

# 5. Explicitly excluded from MVP

- Automatic government complaint submission
- Government login
- OTP automation
- CAPTCHA bypass
- Private government APIs
- Scraping authenticated endpoints
- Nationwide coverage
- Exact road ownership claims without authoritative data
- Contractor liability claims
- Tender inference
- YOLO model training
- Drive Mode
- Continuous background camera
- Public social network
- User accounts
- Complex analytics dashboard
- Payment
- Push notifications
- Automatic complaint resolution detection

---

# 6. Functional requirements

## FR-001 Capture image
The user can capture or upload a road image.

Acceptance:
- JPEG/PNG/WebP accepted where browser support exists.
- Image preview appears before analysis.
- User can retake/remove the image.

## FR-002 Preserve complete frame
The original camera frame must not be cropped before analysis.

Acceptance:
- frontend sends the full image;
- server does not crop it;
- tests fail if a crop parameter is introduced into the analysis path.

## FR-003 Obtain location
The application requests browser/device geolocation.

Location object:
- latitude
- longitude
- accuracy
- capturedAt

If location permission is denied:
- user may retry;
- user may continue only into an explicit unrouted/manual-route state.

## FR-004 AI analysis
AI returns structured output.

Minimum fields:
- image quality
- assessment
- damage type
- severity
- description
- reason

## FR-005 Reject irrelevant images
The system should identify:
- non-road images;
- unusable images;
- extremely poor visibility;
- unrelated objects.

It should not invent damage.

## FR-006 Mohali validation
The system must determine whether the location is inside the supported service area using the configured method.

MVP can use a conservative Mohali boundary configuration rather than claiming exact administrative road ownership.

## FR-007 Routing
The system selects a verified complaint route from the local source registry.

If no route can be established:
- mark `unrouted`;
- show official fallback channels;
- do not guess.

## FR-008 Duplicate detection
Before generating a new report, search recent local reports.

Suggested initial duplicate rule:
- within 30 metres;
- same damage type;
- within previous 30 days;
- not closed/cancelled.

This is configurable and must not be presented as a scientifically proven threshold.

## FR-009 Complaint generation
Generate:
- subject;
- body;
- location;
- damage;
- severity;
- date/time;
- GPS;
- optional map link;
- photo attachment reference.

## FR-010 User review
The user can edit:
- subject;
- complaint body;
- optional location note;
- severity if they disagree with AI.

AI output must remain distinguishable from user edits.

## FR-011 Official handoff
The app opens the selected official channel.

For email:
- use `mailto:` or native composer where available;
- never report “submitted” merely because the composer opened.

For web portal:
- open the official portal URL;
- show instructions;
- user submits manually.

## FR-012 Reference ID
After submission, user can enter:
- official reference/complaint ID;
- submission date;
- optional note.

## FR-013 History
User can see:
- date;
- image thumbnail;
- issue type;
- location;
- status;
- reference ID.

---

# 7. Non-functional requirements

## NFR-001 Reliability
No unhandled exception should destroy the report.

## NFR-002 Security
No provider API secret may be shipped to the browser.

## NFR-003 Privacy
Do not collect personal information unless necessary.

## NFR-004 Performance
Initial UI should load quickly on a normal student laptop/mobile connection.

AI requests may take several seconds; show explicit progress.

## NFR-005 Accessibility
Keyboard navigation, visible focus, labels, readable contrast and meaningful error messages.

## NFR-006 Auditability
Every important generated decision should have:
- source;
- timestamp;
- version;
- status.

## NFR-007 Maintainability
AI provider, routing registry and complaint templates must be replaceable independently.

---

# 8. Product states

### Report lifecycle
`created`
→ `image_ready`
→ `location_ready`
→ `analysing`
→ `analysed`
→ `routing`
→ `routed`
→ `duplicate_check`
→ `complaint_ready`
→ `review`
→ `handoff_opened`
→ `submitted_by_user`
→ `reference_recorded`

Failure/alternate:
- `needs_review`
- `unrouted`
- `duplicate`
- `cancelled`
- `failed`

---

# 9. User stories

### US-001
As a citizen, I want to photograph road damage so that I can report it.

### US-002
As a citizen, I want the app to identify the type of damage so that I do not have to know technical terminology.

### US-003
As a citizen, I want my GPS location included so that the complaint is actionable.

### US-004
As a citizen, I want the system to suggest the appropriate Mohali complaint channel.

### US-005
As a citizen, I want to review the complaint before sending it.

### US-006
As a citizen, I want to save the official reference ID after I submit the complaint.

### US-007
As a citizen, I want the system to warn me when I am probably reporting the same defect twice.

---

# 10. Success metrics for the college MVP

Technical:
- 100% critical tests pass.
- No API key in frontend bundle.
- No accidental automatic submission.
- No malformed AI response reaches the UI.
- No route is returned without a valid registry record.

Demo:
- image → detection → location → route → complaint → handoff → reference ID works.

AI:
- evaluate on a small human-labelled test set;
- report precision, recall and confusion matrix;
- do not claim benchmark performance before measuring it.
