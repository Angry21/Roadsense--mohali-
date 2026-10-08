# RoadSense: AI-Powered Road Damage Detection and Intelligent Complaint Assistance System for Mohali

> An AI-assisted civic reporting system prototype that empowers citizens to capture road damage, analyze it using computer vision, validate whether the location falls within the supported Mohali service area, check for possible duplicates, prepare a structured complaint, and hand the citizen off to verified official grievance channels.

**Geographic Scope:** SAS Nagar / Mohali only (Bounding Box: 30.65°–30.78° N, 76.68°–76.82° E)  
**Status:** Milestone 7 – Final QA, UI Polish, Deployment & Viva Demonstration Readiness Complete  
**Academic Type:** Final Year College Capstone Project / Responsive Web Prototype  

---

## 1. Problem Statement & Solution

### The Civic Problem
Road damage (potholes, surface breakups, failed patches) in urban centers like Mohali causes vehicle damage, traffic hazards, and safety risks. While municipal grievance mechanisms exist, citizens often face severe friction:
- Unclear municipal complaint channels and jurisdictional ambiguity.
- Difficulty structuring actionable complaints with objective evidence (coordinates, defect classification, severity).
- Unintentional duplicate complaints clogging administrative queues.

### The RoadSense Solution
RoadSense bridges the civic reporting gap by acting as an **intelligent complaint assistance system** with a streamlined, zero-friction flow:

```text
                PHOTO
                  │
                  ▼
        ┌──────────────────┐
        │ LOCAL YOLO        │
        │ POTHOLE DETECTOR  │
        └────────┬─────────┘
                 │
                 ▼
       Pothole + Bounding Box
                 │
                 ▼
          LOCATION RESOLVER
                 │
       ┌─────────┼──────────┐
       ▼         ▼          ▼
     EXIF      MANUAL      CURRENT
      GPS       PIN         GPS
       │         │           │
       └─────────┼───────────┘
                 ▼
        MOHALI VALIDATION
                 │
                 ▼
        DUPLICATE CHECK
                 │
                 ▼
          SAVE REPORT
                 │
                 ▼
       COMPLAINT GENERATOR
                 │
                 ▼
       OFFICIAL HANDOFF
```

1. **Full-Frame Evidence Capture:** Captures high-resolution smartphone road photos (JPEG, PNG, WebP) while strictly preserving the uncropped, full camera frame.
2. **Immediate AI Defect Detection (Local YOLOv8):** Analyzes the image immediately using a fine-tuned local YOLOv8 model (`pothole_yolov8.pt`), rendering responsive bounding boxes with model detection confidence. Never blocks analysis on missing GPS.
3. **Flexible Location Resolution:**
   - Prioritizes embedded photo EXIF GPS if available.
   - If GPS metadata is absent, provides 3 unblocked choices:
     - 📍 **Pin on Map:** Interactive Leaflet / OpenStreetMap picker centered on Mohali with sector presets (`source: 'manual'`).
     - 📱 **Current Location:** Explicit browser GPS acquisition (`source: 'browser'`).
     - 🚫 **Continue Unrouted:** Classifies report as unrouted (`source: 'none'`).
4. **Service-Area Validation & Source-Backed Channel Routing:** Validates coordinates against the Mohali municipal envelope (SAS Nagar), suggesting official grievance channels from a verified registry.
5. **Explainable Duplicate Check:** Automatically detects nearby existing reports within 30 meters and 30 days using MongoDB 2dsphere indexing.
6. **Persistence & Local Report History:** Securely saves reports to MongoDB Atlas, scoped privately to the local installation ID.
7. **Deterministic Complaint Drafting & User Review:** Generates a factual civic complaint draft that the citizen can review and edit.
8. **Official Handoff & Citizen Confirmation:** Hands the citizen off to official government portals, WhatsApp, or helplines. **The citizen explicitly submits externally.**
9. **Reference ID Tracking:** Allows citizens to record the official government grievance reference ID.

---

## 2. Core Non-Negotiable Invariants

| Invariant | System Rule | Implementation Guarantee |
|---|---|---|
| **No Automatic Submission** | RoadSense NEVER submits government complaints automatically (`handoff_opened` ≠ `submitted_by_user`). | Opening a portal or phone call only sets `handoff_opened`. Only explicit citizen confirmation sets `submitted_by_user`. |
| **Full-Frame Preservation** | The image sent to the AI pipeline represents the complete camera frame. | Zero image cropping, zero ROI masking, zero bounding-box slicing. Preview uses `object-contain`. |
| **No Invented Governance** | RoadSense suggests official channels; it NEVER claims to resolve legal road ownership. | Language strictly states "Suggested complaint channel", never "Confirmed road owner" or "Responsible contractor". |
| **Fail-Closed Routing** | GPS uncertainty overlapping municipal boundaries fails closed to verified statewide fallback channels. | Circular uncertainty check marks borderline locations as `unrouted` rather than guessing. |
| **No Fabricated AI Claims** | The AI never invents metrics, dimensions, or fake confidence scores. | Strict Zod schema rejects unvalidated confidence percentages or dimensional hallucinations. |
| **Explainable Duplicates** | Duplicate detection is deterministic and non-accusatory. | Labelled strictly as "Possible duplicate" or "Potential duplicate", never "Confirmed duplicate". |
| **Installation ID Scoping** | Browser installation ID is a local convenience mechanism, NOT authentication. | Scopes report history on device without claiming false user authentication. |

---

## 3. Verified Official Channels Baseline

RoadSense routes complaints only to official channels verified against Punjab government registries:

| Entity | Channel Type | Contact / Destination | Official Source Provenance |
|---|---|---|---|
| **MC SAS Nagar (Mohali)** | Web Portal | [MC SAS Nagar Portal](https://e-nigam.punjab.gov.in/Home/ContactUs?mcid=1001) | E-Nigam SAS Nagar (Source S-001) |
| **MC SAS Nagar (Mohali)** | Toll-Free Centre | `1800-137-0007` | MC Mohali Citizen Charter (Source S-002) |
| **Punjab Local Government** | mSewa Portal | [mSewa Grievance Portal](https://e-nigam.punjab.gov.in/LGContact/ContactUs) | E-Nigam Punjab Local Govt (Source S-003) |
| **Punjab Local Government** | WhatsApp | `87509-75975` | E-Nigam Punjab Local Govt (Source S-003) |
| **Punjab Local Government** | Statewide Helpline | `1800-1800-0172` | E-Nigam Punjab Local Govt (Source S-003) |
| **Punjab Local Government** | Official Email | `pgrs.lg@punjab.gov.in` | E-Nigam Punjab Local Govt (Source S-003) |

*Registry source:* `data/mohali-authorities.json` (Registry Version 1.0, re-verified October 2026).

---

## 4. Architecture & Monorepo Structure

```
roadsense/
├── client/                     # React 18 + Vite + TypeScript Frontend
│   ├── src/
│   │   ├── app/App.tsx          # Client routing & application shell
│   │   ├── context/             # ReportContext (lifecycle state machine)
│   │   ├── pages/               # Capture, Location, Analysis, Routing, Complaint, Handoff, Reference, History, Sources
│   │   ├── services/            # apiClient.ts (HTTP client with installation header)
│   │   └── utils/               # Image validation, geolocation math
│   ├── vite.config.ts
│   └── package.json
├── server/                     # Node.js + Express + TypeScript Backend
│   ├── src/
│   │   ├── config/index.ts      # Native environment configuration
│   │   ├── db/connection.ts     # Resilient MongoDB Mongoose connection
│   │   ├── middleware/          # Security headers (Helmet), CORS, RequestId, ErrorHandler
│   │   ├── models/Report.ts     # GeoJSON 2dsphere schema & application report model
│   │   ├── registry/            # Authority registry provider
│   │   ├── routes/              # /api/health, /api/analyze, /api/route, /api/reports
│   │   └── services/            # AIProvider (OpenAI + Mock), RoutingProvider, duplicateDetection, reportPersistence
│   ├── tests/                   # 121 comprehensive server integration tests
│   └── package.json
├── shared/                     # Shared TypeScript contracts & domain models
│   ├── src/
│   │   ├── complaintGenerator.ts # Deterministic civic complaint generation engine
│   │   ├── types/index.ts       # Full API contracts & report state machine definitions
│   │   └── index.ts
│   └── package.json
├── data/
│   └── mohali-authorities.json # Authoritative source-backed authority registry
├── .env.example                # Environment variable configuration template
└── package.json                # npm workspaces root orchestrator
```

---

## 5. Development & Deployment Runbook

### Prerequisites
- **Node.js**: ≥ 18 LTS (Node.js 22 tested and verified)
- **npm**: ≥ 9
- **MongoDB**: MongoDB Atlas cluster or local MongoDB instance (MongoDB 6+)

### Local Development Setup

```bash
# 1. Clone the repository
git clone <repository-url>
cd roadsense

# 2. Configure environment
cp .env.example .env
# Set MONGODB_URI in .env (and optionally AI_API_KEY if testing real vision API)

# 3. Install all dependencies across all workspaces
npm install

# 4. Verify code quality and baseline
npm run typecheck
npm run lint
npm run test

# 5. Start development servers concurrently
npm run dev:server    # Starts backend API on http://localhost:4000
npm run dev:client    # Starts Vite frontend on http://localhost:5173
```

### Production Build & Deployment

```bash
# 1. Build all workspaces (shared, server, client)
npm run build

# 2. Start production server (serves API on port 4000)
npm run start
```

### Deployment Configuration Variables

| Variable | Scope | Purpose | Default / Example |
|---|---|---|---|
| `NODE_ENV` | Server | Environment mode | `production` |
| `PORT` | Server | HTTP port | `4000` |
| `MONGODB_URI` | Server only | MongoDB connection string | `mongodb+srv://user:pass@cluster.mongodb.net/roadsense` |
| `AI_PROVIDER` | Server only | AI Vision adapter (`mock` or `openai`) | `mock` (or `openai` for live vision) |
| `AI_API_KEY` | Server only | OpenAI API Key (never exposed to client) | `sk-...` |
| `CLIENT_ORIGIN` | Server | Allowed CORS origin | `http://localhost:5173` or production frontend URL |
| `VITE_API_BASE_URL` | Client | Backend API prefix (if hosted on separate domain) | `/api` |

---

## 6. Viva Demonstration Script (Step-by-Step Scenario)

This workflow demonstrates the complete 15-step citizen journey reliably:

1. **Launch Application:** Open `http://localhost:5173`. Show the clean Home screen emphasizing that **RoadSense covers Mohali and assists citizens without automatic submission**.
2. **Select Image (`/capture`):** Click "Start reporting". Upload or choose a sample road damage photo (e.g., pothole). Observe the full-frame preview utilizing `object-contain`.
3. **Acquire Location (`/location`):** Click "Continue to Location". Click "Get Current Location" (or select "Continue without location" to test unrouted fallback). Confirm GPS coordinates and accuracy reading.
4. **AI Vision Analysis (`/analysis`):** Click "Analyze with AI". The system securely streams the complete, uncropped buffer to the AI provider adapter.
5. **Review Assessment:** Inspect classified defect (`Pothole`), severity (`High`), factual reason, and confirm that **no fake confidence scores or hallucinated measurements are shown**.
6. **Service-Area Validation (`/routing`):** Observe Mohali service-area bounding-box calculation. The system suggests Municipal Corporation SAS Nagar with verified source URLs (Source S-001, S-002) and explicit limitations.
7. **Explainable Duplicate Check:** The system checks for nearby existing reports within 30m. If present, it presents an advisory badge ("Possible duplicate report nearby") without blocking the user.
8. **Save Report & Generate Draft:** Click "Continue to Complaint". The report is persisted to MongoDB Atlas with unique ID `RS-MHL-...`.
9. **Complaint Review & Customization (`/complaint`):** View the generated civic complaint draft. Edit the subject or add a location note. Observe the "Customized" badge.
10. **Official Handoff (`/handoff`):** Click "Proceed to Official Handoff". Point out the prominent warning: *"RoadSense does not submit complaints on your behalf."*
11. **Channel Action:** Click "Open portal", "Call helpline", or "WhatsApp". The action opens in a new tab/action and updates report state to `handoff_opened`. Point out that **the report is NOT yet marked as submitted**.
12. **User Confirmation:** Click "Yes, I submitted it". The report state transitions to `submitted_by_user`.
13. **Reference Recording (`/reference`):** The citizen enters the tracking code received from the municipal portal (e.g. `MC-MHL-2026-8941`) and clicks "Save reference ID".
14. **Local History (`/history`):** The citizen is navigated to "My Reports". Show the saved report with status `reference_recorded`, timestamp, coordinates, and full details.
15. **Demonstration of Invariants:** Refresh the page to demonstrate persistence; show unrouted fallbacks; show error handling if GPS is denied.

---

## 7. Upstream Attribution & Academic Integrity

- **Upstream Concept Inspiration:** RoadSense – Mohali was conceptually inspired by the public open-source project [coding-parrot/pothole-reporter](https://github.com/coding-parrot/pothole-reporter) (MIT licensed).
- **Academic Distinction:** The upstream project’s code, system design, or architecture are **not claimed as original student work**. RoadSense represents an independent, localized college prototype designed specifically for SAS Nagar (Mohali), Punjab, featuring source-backed government registries, explainable duplicate detection, strict full-frame preservation, and zero automatic government submission.

---

## 8. Academic Limitations

1. **Geographic Confinement:** The bounding envelope is strictly limited to SAS Nagar (Mohali). Reports outside this envelope intentionally fail closed.
2. **No Legal Road Ownership Guarantee:** Suggesting Municipal Corporation SAS Nagar does not certify whether a particular road is municipal, PWD, GMADA, NHAI, or private.
3. **No Automated Government Submission:** RoadSense does not interface directly with internal government APIs or bypass CAPTCHA/OTP systems. The citizen remains the sovereign submitter.
4. **Computer Vision Constraints:** Visual analysis assesses surface conditions only and cannot measure physical cavity depth or subsurface structural integrity.
5. **Demonstration Device Scoping:** Installation ID isolation is an MVP privacy scoping mechanism for local devices, not an authenticated enterprise user identity system.

---

## 9. Verification & Quality Metrics

- **Unit & Integration Tests:** **228 tests passing** across 26 suites (131 server tests, 97 client tests)
- **TypeScript Typecheck:** 0 errors across `@roadsense/shared`, `@roadsense/server`, `@roadsense/client`
- **Linting:** 0 ESLint errors, 0 ESLint warnings
- **Production Build:** Clean builds for shared library, Express backend, and Vite client bundle
- **Security Audit:** Zero secrets committed; `.env` git-ignored; Helmet security headers active; sanitised production error messages.

---

## 10. Demonstration Documentation & Guides

- **[DEMO_GUIDE.md](file:///d:/EXAMS/sem%207/Roadsense/DEMO_GUIDE.md):** Quick start demonstration runbook covering all 4 deterministic flows using `demo-data/`.
- **[FINAL_DEMO_SCRIPT.md](file:///d:/EXAMS/sem%207/Roadsense/FINAL_DEMO_SCRIPT.md):** 5-7 minute spoken presentation script for college examiners and viva evaluators with Q&A answers.
- **[FINAL_AI_LOCATION_DEMO_REPORT.md](file:///d:/EXAMS/sem%207/Roadsense/FINAL_AI_LOCATION_DEMO_REPORT.md):** Comprehensive hardening report, EXIF technical specs, and honest YOLO status evaluation.
