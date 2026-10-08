# RoadSense – Mohali: Comprehensive Demonstration Guide

> **Formal Title:** RoadSense: AI-Powered Road Damage Detection and Intelligent Complaint Assistance System for Mohali  
> **Target Audience:** Project Examiners, Viva Evaluators, and Demonstrators  
> **Status:** M1–M7 Complete & Demonstration-Hardened  

---

## Architecture Pipeline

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

---

## 1. Quick Start Demonstration Setup

### Step 1: Environment Activation & Verification
In PowerShell on Windows, always activate the virtual environment and verify all test suites:

```powershell
# 1. Activate Environment
. .\.venv\Scripts\Activate.ps1

# 2. Run Complete Verification Suite (All green: 230 passing tests)
npm run typecheck
npm run lint
npm test
```

### Step 2: Launch Application Stack
You can start all services concurrently with one script:
```powershell
. .\.venv\Scripts\Activate.ps1; .\run-roadsense.ps1
```
Or double-click `start-roadsense.bat`. This automatically launches:
1. **YOLO Engine Microservice:** `http://127.0.0.1:5005`
2. **Backend API Server:** `http://localhost:4000`
3. **Frontend Application:** `http://localhost:5173`

---

## 2. Prepared Test Images (`demo-data/`)

RoadSense includes a pre-generated, validated demonstration image suite in `demo-data/`:

| File Name | Format | Embedded EXIF GPS | AI Scenario | Key Pedagogical Concept |
| :--- | :--- | :--- | :--- | :--- |
| **`demo-real-pothole-with-gps.jpg`** | JPEG | **Yes** (30.7046° N, 76.7179° E) | **Damaged / 3 Potholes (86.5%)** | Real photographic evidence + full automated pipeline in Mohali service envelope |
| **`demo-real-pothole-no-gps.webp`** | WebP | None (`source = 'none'`) | **Damaged / 3 Potholes (86.5%)** | Real photo without GPS; proves YOLO runs first, unblocking map pin picker |
| **`demo-clean-road.jpg`** | JPEG | None (`source = 'none'`) | **Undamaged / Clean Road (0 defects)** | False-positive suppression on clean asphalt surface |
| **`demo-poor-quality.jpg`** | JPEG | None (`source = 'none'`) | **Quality Rejected / Needs Review** | Fail-closed image quality validation without hallucinating defects |

---

## 3. Four Deterministic Demonstration Flows

### Flow 1: Complete Happy Path (Real Photo + EXIF GPS in Mohali)
*Demonstrates: Full-frame capture, immediate local YOLOv8 detection, automatic EXIF extraction, Mohali boundary check, MC Mohali complaint routing, draft generation, civic handoff, and reference recording.*

1. Navigate to `http://localhost:5173`.
2. Click **Start Report**.
3. In Step 1 (**Capture**):
   - Click **Choose from files** and select `demo-data/demo-real-pothole-with-gps.jpg`.
   - **Point out to examiner:**
     - The image is rendered **full-frame** with `object-contain` (no cropping or ROI masking).
     - Green pill appears below image: `📍 Photo GPS detected: 30.7046°, 76.7179° · Alt: 312m`.
   - Click **Analyze road damage →**.
4. In Step 2 (**Analysis**):
   - **Point out to examiner:**
     - Local YOLOv8 inference runs immediately on CPU with bounding box overlays.
     - Detects 3 potholes (primary cavity: **86.5%** confidence).
     - Academic disclaimer clearly separates visual detection confidence from physical civil severity.
   - Click **Set location →**.
5. In Step 3 (**Location**):
   - **Point out to examiner:**
     - RoadSense did **NOT** query the examiner's current office/hostel location. It preserved where the photo was shot!
     - Badge: `📍 Photo EXIF GPS`.
     - Coordinates: `30.704600° N, 76.717900° E, Altitude 312m`.
     - Service Area Validation: `✓ Supported Mohali service area — coordinates fall inside SAS Nagar / Mohali service envelope`.
   - Click **Use photo location & continue →**.
5. In Step 4 (**Routing & Service-Area Validation**):
   - **Point out to examiner:**
     - Location evidence card shows `📍 Photo EXIF GPS`.
     - Suggested channel: **Municipal Corporation SAS Nagar (Mohali)**.
     - Channel action: `Open official portal` (links to `https://e-nigam.punjab.gov.in/...`) and helpline `1800-137-0007`.
     - Source provenance: Registry version, source ID, and last verified date.
     - **Critical Legal Limitation Notice:** Prominently explains that routing suggests official grievance channels and **does not determine legal road ownership**.
   - Click **Continue to complaint draft →** (triggers automated 30m / 30d duplicate check & saves report to MongoDB Atlas).
6. In Step 5 (**Complaint Draft & Handoff**):
   - **Point out to examiner:**
     - Auto-generated subject and formal complaint body referencing coordinates and defect.
     - Citizen can review and edit the draft freely.
     - Click **Open MC Mohali Portal ↗**.
     - Status updates to `handoff_opened`. Emphasize: **Opening portal does NOT mark the complaint submitted**. RoadSense never fabricates government confirmation!
   - Click **I have submitted this grievance →**.
7. In Step 6 (**Record Reference ID**):
   - Enter reference number received from government (e.g. `MC-MHL-2026-8841`).
   - Click **Save Reference ID**.
   - Status updates to `reference_recorded`.
8. In Step 7 (**My Reports / History**):
   - Click **My Reports** in the navbar.
   - Report appears in MongoDB-backed local history with status, timestamp, defect type, and government reference ID.

---

### Flow 2: Clean Road Detection
*Demonstrates: System correctly identifies undamaged pavement and does not file spurious complaints.*

1. Start new report and upload `demo-data/demo-clean-road.jpg`.
2. Step 2 (**Analysis**): Local YOLOv8 evaluates pavement:
   - Assessment: `No significant damage detected` (`undamaged`).
   - Detections count: 0 (No false alarms).
   - Description: `The road surface appears intact and free of significant defects.`
3. Click **Set location →**.
4. In Step 3 (**Location**): Choose **Continue without location (Unrouted report) →**.
5. Continues cleanly without generating a false pothole grievance.

---

### Flow 3: Real Pothole without GPS & Interactive Map Pin Picker
*Demonstrates: Zero-friction flow when photo lacks EXIF GPS; YOLO runs first and Map Pin Picker unblocks report.*

1. Start report and upload `demo-data/demo-real-pothole-no-gps.webp`.
2. Notice in Step 1: Green pill is absent; status notes: `No embedded GPS · Location can be provided in next steps`. User is NOT blocked!
3. Click **Analyze road damage →**.
4. Step 2 (**Analysis**): YOLOv8 detects **3 potholes** with bounding boxes and **86.5%** confidence.
5. Click **Set location →**.
6. In Step 3 (**Location**): Three unblocked options appear:
   - **Option 1 (📍 Pin on Map):** Open interactive Leaflet map centered on Mohali (`30.7046° N, 76.7179° E`). Drag pin or click a preset (Sector 62, Phase 7, Phase 3B2, Airport Road). Sets `source = 'manual'`.
   - **Option 2 (📱 Current Device Location):** Live browser GPS (`source = 'browser'`).
   - **Option 3 (🚫 Continue without location):** Unrouted statewide fallback (`source = 'none'`).
7. Select **Pin on Map**, pick **Phase 7, Mohali**, and click **Save pinned location & continue →**.
8. Proceeds smoothly to Routing, Complaint Draft, and Handoff!

---

### Flow 4: Poor Optical Quality / Rejection
*Demonstrates: Fail-closed image validation when photo is blurred or unreadable.*

1. Start report and upload `demo-data/demo-poor-quality.jpg`.
2. In Step 2 (**Analysis**):
   - Analysis reports: `Image Quality: Rejected` / `Needs Review`.
   - Prevents flawed data from propagating to municipal complaint drafts.

---

## 4. AI Provider Architecture: Mock vs OpenAI

RoadSense features an adapter-based AI provider layer:

```
          ┌───────────────────────────────────┐
          │      AIProvider Interface         │
          └─────────────────┬─────────────────┘
                            │
            ┌───────────────┴───────────────┐
            ▼                               ▼
┌───────────────────────┐       ┌───────────────────────┐
│     MockAIProvider    │       │    OpenAIProvider     │
│  (Zero-Cost, Offline, │       │  (Live Vision API,    │
│   Deterministic Demo) │       │   Structured JSON)    │
└───────────────────────┘       └───────────────────────┘
```

- **Default Mode (`AI_PROVIDER=mock`):** 100% deterministic, zero cost, works without internet or API credits, guarantees viva demonstrations never fail due to network or billing hiccups.
- **Production Vision Mode (`AI_PROVIDER=openai`):** Reads `OPENAI_API_KEY` from `.env`, sends full uncropped base64 buffer, strictly validates returned JSON against `RoadAnalysisSchema`.
