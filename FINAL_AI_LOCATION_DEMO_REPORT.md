# RoadSense – Mohali: Final AI, Location & Demonstration Hardening Report

> **Project:** RoadSense: AI-Powered Road Damage Detection and Intelligent Complaint Assistance System for Mohali  
> **Milestones:** M1 through M7 Completed & Fully Hardened  
> **Date of Evaluation:** October 2026  
> **Status:** Fully Verified (230 Automated Tests Green, 0 Typecheck Errors, 0 Lint Errors, Clean Production Build)  

---

## 1. Executive Summary & Core Achievements

This final hardening cycle resolved the user journey friction and integrated real, local vision intelligence into **RoadSense – Mohali**:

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

1. **Workflow Reversal (Zero Friction UX):**
   - **Previous Flow:** `Capture -> Location -> AI Analysis` blocked users when selecting an existing photo that lacked EXIF GPS.
   - **Corrected Flow:** `Image Capture -> Immediate Road Damage/Pothole Detection (YOLOv8) -> Location Resolution -> Mohali Routing -> Duplicate Check -> Complaint Draft -> Official Handoff`.
   - RoadSense **never blocks** road defect analysis simply because GPS metadata is absent.

2. **Real Local YOLOv8 Pothole Detection:**
   - Integrated fine-tuned YOLOv8 weights (`Harisanth/Pothole-Finetuned-YOLOv8`) running 100% locally on CPU without external API dependencies.
   - Designed a dual-mode inference architecture:
     - **Fast path:** Persistent local HTTP daemon on `http://127.0.0.1:5005` (~350 ms latency).
     - **Resilient fallback:** On-demand process execution via `LocalYOLOProvider.ts` in Node.js.
   - Full support for JPEG, PNG, and **WebP** formats.
   - Verified on the user's real road test image (`our-national-pothole-is-here-v0-ws6aeb8ad9j11.webp`): detected **3 potholes** with **86.5%**, **82.3%**, and **55.5%** model confidence.
   - Responsive SVG bounding box overlay rendered directly on the full-frame image with confidence badges.

3. **Academic & Operational Distinction: Detection Confidence vs Damage Severity:**
   - **Detection Confidence ($0\% - 100\%$):** Model's visual statistical certainty that a cavity depression is present.
   - **Damage Severity (`low` / `medium` / `high` / `unknown`):** Physical cavity extent, explicitly noted as requiring human municipal civil inspection.

4. **Multi-Modal Location Resolution (`LocationPage.tsx`):**
   - **Path A (Photo EXIF GPS Present):** Automatically parsed via pure TypeScript EXIF scanner, validated against the Mohali municipal envelope, and passed forward without friction.
   - **Path B (Option 1 - Pin on Map):** Interactive Leaflet / OpenStreetMap picker centered on Mohali (`30.7046° N, 76.7179° E`) with draggable pin and one-click sector presets (Sector 62, Phase 7, Phase 3B2, Airport Road). Sets `location_source = 'manual'`.
   - **Path C (Option 2 - Current Device Location):** Explicit user button only. Acquires live browser GPS, sets `location_source = 'browser'`.
   - **Path D (Option 3 - Continue Unrouted):** Allows user to proceed without location, classifying the report as `UNROUTED` and providing statewide Punjab Local Government channels (PGRMS / 1800-1800-0172).

---

## 2. Verified Baseline Metrics

- **Total Automated Tests:** **230 tests passing (100% green)**
  - Server tests: 133 tests (`aiProvider`, `aiSchema`, `analyzeRoute`, `complaintGenerator`, `duplicateDetection`, `exifParser`, `health`, `registry`, `reportModel`, `reportsEndpoint`, `routeEndpoint`, `routingService`, `localYoloProvider`)
  - Client tests: 97 tests (`CapturePage`, `LocationPage`, `AnalysisPage`, `RoutingPage`, `ComplaintPage`, `HandoffPage`, `ReferencePage`, `HistoryPage`, `HomePage`, `StatusBadge`, `useGeolocation`, `imageValidation`, `locationValidation`)
- **TypeScript Typecheck:** **0 errors** across all packages (`@roadsense/shared`, `@roadsense/server`, `@roadsense/client`).
- **ESLint Code Quality:** **0 errors, 0 warnings** across all files.
- **Production Bundle:** Clean build via Vite and TypeScript compiler.

---

## 3. Empirical Test on Demonstration WebP Image

- **Test Image:** `our-national-pothole-is-here-v0-ws6aeb8ad9j11.webp`
- **Resolution:** $1080 \times 1400$ px (WebP format, 98.4 KB)
- **Model:** YOLOv8 Finetuned on Pothole Cavities (`server/models/pothole_yolov8.pt`, 22.5 MB)
- **Full-Frame Invariant:** Verified intact. Zero cropping or spatial masking performed.

| Detection | Class | Coordinates $[x_1, y_1, x_2, y_2]$ | Dimensions | Confidence | Description |
| :---: | :---: | :---: | :---: | :---: | :--- |
| **Box 1** | `pothole` | $[55.42, 267.36, 1026.96, 1054.55]$ | $971.5 \times 787.2\text{ px}$ | **86.52%** | Primary deep central roadway cavity |
| **Box 2** | `pothole` | $[56.33, 292.90, 716.88, 1055.11]$ | $660.5 \times 762.2\text{ px}$ | **82.28%** | Severe left-side surface fracture |
| **Box 3** | `pothole` | $[879.51, 275.85, 1005.49, 319.70]$ | $126.0 \times 43.8\text{ px}$ | **55.53%** | Distant right-lane pavement depression |

*Reference: Full architectural details, dataset provenance, and academic limits are recorded in [MODEL_CARD.md](file:///d:/EXAMS/sem%207/Roadsense/MODEL_CARD.md).*

---

## 4. How to Run the Demonstration

### One-Click Launch (Windows)
Double-click `start-roadsense.bat` (or execute `.\run-roadsense.ps1` in PowerShell). This launches:
1. **Local YOLO Engine:** `http://127.0.0.1:5005` (Fast in-memory inference)
2. **Backend API Server:** `http://localhost:4000` (Node.js + Express + MongoDB)
3. **Frontend Client:** `http://localhost:5173` (React + Vite + Leaflet)
4. Opens browser automatically at `http://localhost:5173`.

### Viva Demonstration Steps for Teachers
1. **Upload Test Image:** Drag and drop `our-national-pothole-is-here-v0-ws6aeb8ad9j11.webp`.
2. **Click "Analyze road damage →":** Watch RoadSense immediately analyze the full uncropped frame.
3. **Inspect AI Results:** Show the teacher the 3 detected pothole bounding boxes drawn on top of the image, the 86.5% confidence tag, and the academic disclaimer.
4. **Step 2 (Location Resolution):** Show that because this photo lacks EXIF GPS, the system presents 3 clear options:
   - Option 1: Pinpoint on the interactive Mohali map (e.g. click "Phase 7" or "Sector 62").
   - Option 2: Use current device GPS.
   - Option 3: Continue unrouted.
5. **Step 3 (Municipal Routing):** Verify SAS Nagar envelope check, showing suggested channel **Municipal Corporation SAS Nagar** and verified source provenance.
6. **Step 4 (Complaint Assistance):** Generate formal grievance draft, copy evidence, and demonstrate handoff without illegal automated submission claims.
