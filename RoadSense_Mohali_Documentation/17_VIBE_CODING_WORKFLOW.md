# Vibe Coding Workflow

## Golden rule

Do not ask the coding agent to “build everything” in one prompt.

Build in controlled milestones.

After each milestone:
1. run tests;
2. inspect diff;
3. run the app;
4. fix errors;
5. commit;
6. only then continue.

---

# Master instruction

Paste this at the start of the coding session:

```text
You are the lead engineer for RoadSense – Mohali.

Build a production-quality college MVP using the repository documentation.

Do not invent government data.
Do not invent APIs.
Do not fabricate confidence.
Do not automatically submit complaints.
Do not infer exact road ownership from a geocoder.
Do not crop the image before AI analysis.
Do not expand scope without explicit approval.

Read all files under docs/ before modifying code.

Treat:
01_PRODUCT_REQUIREMENTS.md
02_SYSTEM_ARCHITECTURE.md
04_AI_SPECIFICATION.md
05_ROUTING_SPECIFICATION.md
08_API_CONTRACT.md
12_TEST_PLAN.md
13_ACCEPTANCE_CRITERIA.md

as binding requirements.

When uncertain, choose the safer/fail-closed behaviour.

Implement only the requested milestone.
Do not silently implement future features.

After coding:
- run relevant tests;
- report files changed;
- report commands executed;
- report remaining failures;
- do not claim success unless verified.
```

---

# Milestone 1 – Scaffold

Prompt:

```text
Implement Milestone 1 only.

Create the monorepo structure for RoadSense.
Create frontend and backend.
Create shared TypeScript types.
Create .env.example.
Create health endpoint.
Create basic Home page.
Create source registry file.
Create README.

Do not implement AI, MongoDB persistence, routing logic or complaint submission yet.

Run typecheck and lint.
Stop and report.
```

---

# Milestone 2 – Capture

```text
Implement Milestone 2 only.

Add camera/file upload.
Preserve full image frame.
Add preview, retake and validation.
Add browser geolocation.
Create report state machine.

Do not add AI yet.

Write unit tests for:
- file validation;
- coordinate validation;
- state transitions.
```

---

# Milestone 3 – AI

```text
Implement Milestone 3 only.

Add server-side AIProvider.
Implement the exact RoadSense AI schema.
Validate output strictly.
Add retry/timeout handling.
Add mock provider for tests.

Never put the API key in the frontend.
Never crop the image.

Add tests for malformed AI responses and negative images.
```

---

# Milestone 4 – Routing

```text
Implement Milestone 4 only.

Implement RoutingService.
Load data/mohali-authorities.json.
Validate location against supported Mohali boundary strategy.
Return source-backed route.
Fail closed when uncertain.

Add routing tests.
Do not use AI to select authority.
```

---

# Milestone 5 – Reports

```text
Implement Milestone 5 only.

Add MongoDB/Mongoose.
Implement report persistence.
Implement duplicate detection.
Implement report history.

Add indexes.
Add integration tests.
```

---

# Milestone 6 – Complaint

```text
Implement Milestone 6 only.

Add deterministic complaint generator.
Add editable complaint UI.
Add official handoff.
Implement email/portal handoff without automatic submission.
Implement manual reference ID recording.

Add lifecycle tests.
```

---

# Milestone 7 – Polish

```text
Implement Milestone 7 only.

Improve mobile UI.
Add loading/error/empty states.
Add accessibility.
Add sources page.
Add privacy/limitations page.
Run complete test suite.
Do not add new product features.
```

---

# Agent stop conditions

Stop immediately if asked to:
- add automatic government submission;
- invent an endpoint;
- scrape a private portal;
- add nationwide routing;
- train YOLO without a labelled dataset;
- expose secrets;
- add public maps before privacy review;
- silently change the data model.
