# RoadSense: AI-Powered Road Damage Detection and Intelligent Complaint Assistance System for Mohali

> An AI-assisted civic-tech platform that empowers citizens to identify road damage, attach location-aware evidence, generate responsible complaint drafts, dispatch complaints through configured email channels, track official responses with citizen privacy (BCC), and enforce **Accountable Complaint Closure** with mandatory after-repair photographic proof.

**Geographic Scope:** SAS Nagar / Mohali only (Bounding Box: 30.65°–30.78° N, 76.68°–76.82° E)  
**Status:** End-Term Finalisation Complete — Full-Stack Monorepo Submission Ready  
**Academic Type:** Final Year B.Tech Capstone Project / Responsive Web Application  
**Future Scope:** Pan-India expansion via configurable municipal jurisdictions, regional languages, and state-level grievance APIs.

---

## 1. Problem Statement & Solution

### The Civic Problem
Road damage (potholes, surface breakups, failed patches) in urban centers like Mohali causes vehicle accidents, waterlogging hazards, and severe safety risks. While municipal grievance mechanisms exist, citizens face persistent hurdles:
1. **Unclear Municipal Channels:** Uncertainty whether a road belongs to Municipal Corporation SAS Nagar, PWD Punjab, GMADA, NHAI, or private colonies.
2. **Lack of Objective Evidence:** Complaints without validated GPS, defect imagery, or classification are deprioritized or rejected.
3. **Ghost Resolutions:** Grievances marked "Resolved" by contractors on paper without physical repairs or photographic verification.
4. **Citizen Privacy Concerns:** Direct grievance emails often expose residents' private contact details to external contractors.

### The RoadSense Solution
RoadSense bridges the civic reporting gap by acting as an **intelligent complaint assistance and accountable closure system**:

```text
       CITIZEN ROAD PHOTOGRAPH
                 │
                 ▼
       ┌──────────────────┐
       │ LOCAL YOLOv8     │  (Full-frame detection, no cropping,
       │ POTHOLE DETECTOR │   detection confidence ONLY)
       └────────┬─────────┘
                │
                ▼
      LOCATION INTELLIGENCE
       ┌────────┼────────┐
       ▼        ▼        ▼
     EXIF     MANUAL   BROWSER
      GPS      PIN       GPS
       │        │         │
       └────────┼─────────┘
                ▼
       MOHALI SERVICE AREA VALIDATION
                ▼
       CIVIC ROAD CONTEXT & PROVENANCE
                ▼
       EXPLAINABLE DUPLICATE CHECK (30m / 30d)
                ▼
       EVIDENCE-GROUNDED COMPLAINT DRAFT
                ▼
       GMAIL SMTP DISPATCH (Citizen in BCC)
                ▼
       DEMO AUTHORITY INBOX & IMAP REPLY SYNC
                ▼
       CITIZEN NOTIFICATION & RESPONSE FORWARDING
                ▼
   ┌─────────────────────────────────────────────────────────┐
   │         ACCOUNTABLE COMPLAINT CLOSURE                   │
   │  • Mandatory After-Repair Photograph                    │
   │  • Anti-Fraud SHA-256 Identical Photo Rejection         │
   │  • GPS Proximity Thresholding (150m check)              │
   │  • Optical Cavity Inspection (Local YOLOv8)             │
   │  • Server Guardrail Blocking Closure Without Proof      │
   │  • Official Human Verification Review Step              │
   │  • Immutable Resolution Audit Trail                     │
   └─────────────────────────────────────────────────────────┘
```

---

## 2. Core Non-Negotiable Invariants

| Invariant | System Rule | Implementation Guarantee |
|---|---|---|
| **Full-Frame Preservation** | The image sent to the AI pipeline represents the complete camera frame. | Zero image cropping, zero ROI masking, zero bounding-box slicing. Preview uses `object-contain`. |
| **Detection Confidence Only** | Model confidence is strictly detection confidence. | Never interpreted as physical pothole depth, millimeter dimensions, or structural engineering risk. |
| **No Invented Governance** | RoadSense suggests official channels; it never invents road ownership. | Language strictly states "Suggested complaint channel", never "Confirmed road owner". |
| **Citizen Privacy (BCC)** | Resident email address is kept private from authority recipients. | Citizen copy is sent via `bcc` on Gmail SMTP dispatch. Responses from the authority are safely forwarded back to the resident. |
| **Fail-Closed Boundary** | GPS uncertainty overlapping municipal boundaries fails closed. | Circular uncertainty check marks borderline locations as `unrouted` rather than guessing. |
| **Mandatory Closure Proof** | A complaint CANNOT be marked resolved without distinct after-repair photographic proof. | Server strictly throws `400 RESOLUTION_EVIDENCE_REQUIRED` if status is patched to `resolved` without verified photo evidence. |
| **Anti-Fraud Integrity Check** | Contractors cannot reuse before-repair photographs to claim resolution. | SHA-256 hash comparison strictly rejects byte-identical submissions with `400 IDENTICAL_EVIDENCE_REJECTED`. |
| **Honest Demarcation** | AI assists in cavity detection, but humans verify physical resolution. | AI checks after-photos for remaining cavities; official human review is required before status transitions to `resolved`. |

---

## 3. Verified Official Channels Baseline (Mohali)

RoadSense routes complaints only to official channels verified against Punjab government registries:

| Entity | Channel Type | Contact / Destination | Official Source Provenance |
|---|---|---|---|
| **MC SAS Nagar (Mohali)** | Web Portal | [MC SAS Nagar Portal](https://e-nigam.punjab.gov.in/Home/ContactUs?mcid=1001) | E-Nigam SAS Nagar (Source S-001) |
| **MC SAS Nagar (Mohali)** | Toll-Free Centre | `1800-137-0007` | MC Mohali Citizen Charter (Source S-002) |
| **Punjab Local Government** | mSewa Portal | [mSewa Grievance Portal](https://e-nigam.punjab.gov.in/LGContact/ContactUs) | E-Nigam Punjab Local Govt (Source S-003) |
| **Punjab Local Government** | WhatsApp | `87509-75975` | E-Nigam Punjab Local Govt (Source S-003) |
| **Punjab Local Government** | Statewide Helpline | `1800-1800-0172` | E-Nigam Punjab Local Govt (Source S-003) |
| **Demo Authority Inbox** | Email (Live Testing) | `onlydemo2112@gmail.com` | Isolated demonstration inbox for test dispatches |

*Registry source:* `data/mohali-authorities.json` (Registry Version 1.0, re-verified October 2026).

---

## 4. Architecture & Monorepo Structure

```
Roadsense/
├── client/                     # React 18 + Vite + Tailwind CSS Frontend
│   ├── src/
│   │   ├── app/App.tsx          # Client routing & application shell
│   │   ├── context/             # ReportContext (lifecycle state machine)
│   │   ├── pages/               # Capture, Location, Analysis, Routing, Complaint, Handoff, Reference, History
│   │   ├── components/common/   # StatusBadge, WorkflowStepper
│   │   ├── services/apiClient.ts# HTTP client with installation ID, resolution submission & verification
│   │   └── utils/               # Image validation, geolocation math
│   ├── vite.config.ts
│   └── package.json
├── server/                     # Node.js + Express + TypeScript Backend
│   ├── src/
│   │   ├── config/index.ts      # Native environment configuration
│   │   ├── db/connection.ts     # Resilient MongoDB Atlas Mongoose connection
│   │   ├── middleware/          # Security headers (Helmet), CORS, RequestId, Multer, ErrorHandler
│   │   ├── models/Report.ts     # Mongoose schema with resolution subdocument & audit trail
│   │   ├── routes/
│   │   │   ├── reports.ts       # Report CRUD, /resolution upload, /verify-resolution review
│   │   │   ├── email.ts         # Dispatch with BCC, simulate-reply, sync-replies
│   │   │   ├── analyze.ts       # Local YOLOv8 inference streaming
│   │   │   └── route.ts         # Mohali boundary routing & OpenStreetMap road context
│   │   ├── services/
│   │   │   ├── resolutionService.ts # Accountable closure, SHA-256 fraud check, proximity check, YOLO check
│   │   │   ├── reportPersistence.ts # MongoDB persistence, anti-manipulation patch guardrails
│   │   │   ├── email/           # Gmail SMTP (`pangelenepangelene@gmail.com`), IMAP polling, demo adapter
│   │   │   ├── ai/LocalYOLOProvider.ts # Python ultralytics runner with pothole_yolov8.pt
│   │   │   ├── duplicateDetection.ts   # Haversine distance & 2dsphere duplicate query
│   │   │   └── civicIntelligence/      # Contextual road classification & complaint generation
│   │   └── scripts/
│   │       └── demonstrateCompleteJourney.ts # 9-step automated end-to-end live demonstration script
│   ├── tests/                   # 17 comprehensive Vitest suites (196 passing tests)
│   └── package.json
├── shared/                     # Shared TypeScript contracts & domain models
│   ├── src/
│   │   ├── types/index.ts       # ReportStatus, ResolutionEvidence, ResolutionAuditEntry, ALLOWED_STATUS_TRANSITIONS
│   │   ├── civicIntelligence.ts # Road context contracts & provenance
│   │   └── complaintGenerator.ts# Deterministic civic complaint generation engine
│   └── package.json
├── data/
│   └── mohali-authorities.json # Authoritative source-backed authority registry
├── .env.example                # Environment variable configuration template
└── package.json                # npm workspaces root orchestrator
```

---

## 5. Development & Execution Runbook

### Prerequisites
- **Node.js**: ≥ 20 LTS (Node.js 22 tested and verified)
- **npm**: ≥ 9
- **Python**: 3.10+ with `torch` and `ultralytics` installed in `.venv`
- **MongoDB**: Live MongoDB Atlas cluster or local MongoDB instance

> [!IMPORTANT]
> **Mandatory Command Rule**: Always activate the Python virtual environment in PowerShell before launching commands:
> ```powershell
> . .\.venv\Scripts\Activate.ps1
> ```

### Step-by-Step Start Commands

```powershell
# 1. Activate Python virtual environment
. .\.venv\Scripts\Activate.ps1

# 2. Verify all tests pass
npm test

# 3. Typecheck and lint codebase
npm run typecheck
npm run lint

# 4. Start backend API server (runs on http://localhost:4000)
npm run dev:server

# 5. In a second terminal (with .venv activated), start frontend client (runs on http://localhost:5173)
npm run dev:client
```

---

## 6. End-to-End Live Demonstration Script

You can execute the complete 9-step automated demonstration script at any time:

```powershell
. .\.venv\Scripts\Activate.ps1
npx tsx server/src/scripts/demonstrateCompleteJourney.ts
```

### Script Execution Flow:
1. **Location Resolution:** Queries OpenStreetMap for Sector 82 / Mohali corridor context and logs provenance.
2. **Contextual Complaint Generation:** Builds factual, evidence-backed complaint text matching road classification.
3. **Gmail SMTP Dispatch with BCC:** Dispatches email from `pangelenepangelene@gmail.com` to `onlydemo2112@gmail.com` with the citizen's address kept private in `bcc`.
4. **Delivery & Attachment Verification:** Verifies uncropped photograph attachment and message ID.
5. **Private Reporter Copy:** Verifies citizen copy was sent via BCC without leaking email to authority.
6. **Simulated Authority Reply:** Posts official reply into the thread (`Ref: MC-MHL-2026-XXXX`).
7. **Inbound IMAP Matching:** Matches incoming reply to the canonical report ID and updates status to `acknowledged`.
8. **Complaint Immutability Check:** Confirms that subsequent re-analyses do not rewrite the historical dispatched grievance.
9. **Accountable Complaint Closure:**
   - **Guardrail 1:** Proves that attempting to mark the report `resolved` without photo evidence is strictly blocked with `400 RESOLUTION_EVIDENCE_REQUIRED`.
   - **Photo Evidence Submission:** Submits distinct after-repair photograph; verifies SHA-256 calculation, proximity check ($< 150\text{m}$), and YOLOv8 optical post-repair analysis.
   - **Guardrail 2:** Proves that attempting to mark `resolved` before review verification is blocked with `400 RESOLUTION_NOT_VERIFIED`.
   - **Official Review Approval:** Executive Engineer approves closure; report transitions to `resolved` and writes to the immutable audit trail.

---

## 7. Quality Metrics & Test Results

- **Server Test Suite:** **17 test files, 196 tests passing** (`npm --prefix server test`)
- **Client Test Suite:** **14 test files, 101 tests passing** (`npm --prefix client test`)
- **Combined Test Coverage:** **297 tests passing** across 31 suites (100% green)
- **TypeScript Typecheck:** 0 errors across `@roadsense/shared`, `@roadsense/server`, `@roadsense/client` (`npm run typecheck`)
- **ESLint Linting:** 0 errors, 0 warnings across monorepo (`npm run lint`)
- **Production Bundle Build:** Clean Vite production build in ~32s (`npm run build`)
- **Security Audit:** Zero credentials committed; Helmet security headers active; citizen privacy preserved via BCC; SHA-256 image anti-manipulation checks active.

---

## 8. Academic Integrity & Upstream Attribution

- **Upstream Inspiration:** RoadSense was conceptually inspired by the public open-source project [coding-parrot/pothole-reporter](https://github.com/coding-parrot/pothole-reporter) (MIT licensed).
- **Independent Implementation:** RoadSense represents independent student work localized specifically for SAS Nagar (Mohali), Punjab. It features local YOLOv8 neural network inference, source-backed government registries, contextual road intelligence, Gmail SMTP integration with BCC privacy, and Section 4 Accountable Complaint Closure controls.

---

## 9. Academic Limitations & Scope Demarcation

1. **Geographic Confinement:** The operational bounding box is strictly limited to SAS Nagar (Mohali), Punjab ($30.65^\circ\text{–}30.78^\circ\text{N}, 76.68^\circ\text{–}76.82^\circ\text{E}$). Pan-India deployment is strictly **Future Scope**.
2. **Road Responsibility:** Suggesting Municipal Corporation SAS Nagar does not certify legal road ownership (roads may belong to PWD, GMADA, NHAI, or private entities).
3. **Honest Demarcation of AI:** Computer vision can detect asphalt cavities on the surface, but **cannot conclusively certify subsurface asphalt compaction or physical load-bearing durability**. Official human verification remains mandatory for complaint closure.
4. **No Automated Government Submission:** RoadSense does not claim automatic government API submission or bypassing of official portals. It assists citizens and dispatches via configured email channels.
