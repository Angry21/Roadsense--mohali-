# RoadSense – Mohali
## Master Engineering & Product Documentation Index

**Project:** RoadSense – Mohali  
**Formal title:** AI-Powered Road Damage Detection and Intelligent Complaint Assistance System for Mohali  
**Documentation version:** 1.0  
**Documentation date:** 2026-10-07  
**Target:** College project / MVP  
**Primary implementation:** Responsive web application  
**Optional later packaging:** Android via Capacitor  
**Geographic scope:** Mohali / SAS Nagar only

---

## 1. Read this first

This documentation package is deliberately much more detailed than a normal college-project specification.

The goal is that a coding agent can implement RoadSense without repeatedly asking the developer to make basic product, API, database, UX, validation, routing, AI-contract, or testing decisions.

**The implementation must obey this priority order:**

1. Safety and truthfulness
2. Explicit product requirements in this documentation
3. Data-source provenance
4. API/data contracts
5. Acceptance tests
6. UI/UX requirements
7. Engineering convenience

If two documents conflict, do not silently choose one. Stop and reconcile the conflict.

---

## 2. Document map

| File | Purpose |
|---|---|
| `01_PRODUCT_REQUIREMENTS.md` | Complete PRD and functional requirements |
| `02_SYSTEM_ARCHITECTURE.md` | Architecture, components, boundaries, data flow |
| `03_USER_FLOWS.md` | Screen-by-screen and state-by-state UX |
| `04_AI_SPECIFICATION.md` | Vision prompt, JSON contract, validation, failure handling |
| `05_ROUTING_SPECIFICATION.md` | Mohali routing, authority registry, fail-closed rules |
| `06_COMPLAINT_ENGINE_SPECIFICATION.md` | Complaint drafting and official-channel handoff |
| `07_DATA_MODEL.md` | MongoDB collections, fields, indexes, lifecycle |
| `08_API_CONTRACT.md` | REST endpoints, request/response contracts |
| `09_FRONTEND_SPECIFICATION.md` | Components, state, validation, accessibility |
| `10_BACKEND_SPECIFICATION.md` | Services, middleware, validation, error handling |
| `11_SECURITY_PRIVACY.md` | Secrets, uploads, location, abuse prevention, privacy |
| `12_TEST_PLAN.md` | Unit, integration, E2E, negative and regression tests |
| `13_ACCEPTANCE_CRITERIA.md` | Definition of Done and grading/demo criteria |
| `14_ERROR_CATALOG.md` | Error codes, user messages, recovery paths |
| `15_DATA_PROVENANCE.md` | Source registry and what each source proves |
| `16_DEPLOYMENT_RUNBOOK.md` | Local setup, environment variables, deployment |
| `17_VIBE_CODING_WORKFLOW.md` | Exact staged prompts and coding-agent rules |
| `18_RESEARCH_AND_ACADEMIC_FRAMING.md` | How to describe inspiration, originality and limitations |
| `19_DEMO_SCRIPT.md` | Teacher demo and presentation sequence |
| `20_MAINTENANCE_CHECKLIST.md` | Future updates and source verification |
| `21_TRACEABILITY_MATRIX.md` | Requirement → implementation → test mapping |
| `22_MVP_CHANGE_CONTROL.md` | Rules preventing scope creep |
| `23_AI_EVALUATION_PLAN.md` | Evaluation dataset and metrics |
| `24_RELEASE_CHECKLIST.md` | Pre-release gate |
| `25_PROJECT_HANDOFF.md` | Final handoff instructions for any developer/agent |

---

## 3. Non-negotiable product rules

### 3.1 No fake government integration
RoadSense does **not** pretend to be connected to a government backend unless a real, documented public API is actually integrated and tested.

### 3.2 User remains the submitter
RoadSense prepares the complaint. The user reviews it and submits it through the official channel.

### 3.3 No fabricated authority
A GPS point must not magically become a specific road owner, contractor, tender, engineer, or department unless the configured authoritative data proves it.

### 3.4 No fabricated AI confidence
Do not display `97% confidence` or similar invented numbers. Use controlled states such as `Detected`, `Not detected`, `Needs review`, or a carefully defined score only if it is genuinely produced and calibrated.

### 3.5 Full-frame analysis
The complete camera frame must be sent to the detector. Do not crop a road band, ROI, centre region, or manually selected patch before AI analysis.

### 3.6 Fail closed
If the system cannot safely determine a route, it must say so and let the user choose a verified official channel manually.

### 3.7 No hidden automation
No complaint is sent merely because a user clicked “Generate”. Opening a portal/email is not equivalent to submission.

### 3.8 MVP first
Do not implement Drive Mode, YOLO training, public maps, tender matching, government API automation, authentication, nationwide coverage, or complex analytics before the core MVP passes all acceptance tests.

---

## 4. Core product sentence

> RoadSense uses a road image, phone location and AI-assisted analysis to prepare a Mohali-specific road-damage complaint, then hands the user off to an official complaint channel for final submission.

---

## 5. Core workflow

**Capture → GPS → AI analysis → damage assessment → Mohali routing → duplicate check → complaint generation → user review → official handoff → user submission → reference ID → local history**

---

## 6. Source baseline

The architecture is inspired by the public `coding-parrot/pothole-reporter` project. Its current documentation emphasizes evidence-based vision analysis, source-backed routing, fail-closed behaviour, local history, duplicate handling and user-controlled complaint submission. RoadSense deliberately implements a smaller Mohali-only version rather than reproducing the upstream production architecture.

The upstream application source is MIT licensed, but academic documentation must still identify it as related work/inspiration. See `18_RESEARCH_AND_ACADEMIC_FRAMING.md`.

---

## 7. Current official Mohali/Punjab source baseline

The project currently uses these sources as its reference baseline:

- Municipal Corporation SAS Nagar official contact/services page:
  `https://e-nigam.punjab.gov.in/Home/ContactUs?mcid=1001`
- Mohali Citizen Charter:
  `https://www.mcmohali.punjab.gov.in/SecureFileStructure/Mohali/CITIZENCHARTER.pdf`
- Punjab Local Government contact/grievance page:
  `https://e-nigam.punjab.gov.in/LGContact/ContactUs`
- Punjab digital citizen information:
  `https://digi.punjab.gov.in/privacy-policy`
  and
  `https://digi.punjab.gov.in/about`

The Citizen Charter currently documents the MC complaint centre and toll-free number `1800-137-0007`; the Punjab Local Government page currently lists mSewa, WhatsApp `87509-75975`, helpline `1800-1800-0172`, and `pgrs.lg@punjab.gov.in`. These values must be re-verified before every public release rather than treated as permanent constants.

---

## 8. Definition of perfect for this project

“Perfect” does **not** mean “never wrong.”

For RoadSense, a high-quality build means:

- it does not fabricate information;
- it exposes uncertainty;
- it preserves evidence;
- it handles bad images;
- it handles denied GPS;
- it handles API failures;
- it handles AI malformed output;
- it does not send complaints accidentally;
- it routes only using verified data;
- it records user actions accurately;
- it can be tested deterministically;
- it can be demonstrated end-to-end;
- every important requirement has a corresponding test.
