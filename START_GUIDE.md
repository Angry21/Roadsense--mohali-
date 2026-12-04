# RoadSense – Mohali: Getting Started & Execution Guide

A practical, up-to-date guide for launching, testing, and demonstrating the **RoadSense – Mohali** civic road reporting platform on Windows.

---

## 1. Architecture Overview

- **Frontend (`@roadsense/client`)**: React 18, Vite, Tailwind CSS, Leaflet mapping (`http://localhost:5173`).
- **Backend (`@roadsense/server`)**: Node.js, Express, TypeScript, Mongoose (`http://localhost:4000`).
- **Shared (`@roadsense/shared`)**: Shared validation, EXIF GPS parser, complaint templates, and status state machine.
- **AI Vision Engine**: Full-frame local YOLOv8 inference (`server/models/pothole_yolov8.pt`) executed via `.venv`.
- **Database**: MongoDB Atlas cluster (`Cluster0`), with secrets strictly loaded from git-ignored `.env` / `server/.env`.
- **Email & Accountable Closure Pipeline**: Dispatches complaints from `pangelenepangelene@gmail.com` to `onlydemo2112@gmail.com` (`DEMO AUTHORITY INBOX — TEST MODE`), forwards notifications, enforces 4-gate verified closure on authority after-repair photos, and purges citizen email PII upon closure.

---

## 2. Prerequisites Checklist

1. **Windows PowerShell**
2. **Node.js**: v20+ or v22+
3. **Python Virtual Environment (`.venv`)**: Root `.venv` containing `torch`, `ultralytics`, and `pillow`.

> [!IMPORTANT]
> **Mandatory Command Rule:** Always activate `.venv` first in every PowerShell session:
> ```powershell
> cd "d:\EXAMS\sem 7\Roadsense"
> . .\.venv\Scripts\Activate.ps1
> ```

---

## 3. How to Start Everything

> [!WARNING]
> **Do NOT use `npm run dev` directly on Windows!**
> In `package.json`, `"dev"` uses `&`, which Windows `cmd.exe` executes sequentially — so it starts only the backend on port `4000` and blocks forever before launching the frontend on port `5173` (causing `ERR_CONNECTION_REFUSED` in your browser). Use one of the two methods below instead.

### Option A — Single Command Launch (Recommended)

Run this one command in Windows PowerShell to activate `.venv` and launch all 3 services (**YOLOv8 Engine `5005`**, **Backend API `4000`**, **Frontend `5173`**) in dedicated windows and open your browser:

```powershell
cd "d:\EXAMS\sem 7\Roadsense"; . .\.venv\Scripts\Activate.ps1; .\run-roadsense.ps1
```

*(You can also double-click `start-roadsense.bat` in File Explorer. If you recently edited TypeScript code, run `npm run build` once before using `.\run-roadsense.ps1` because it launches the compiled server via `npm run start --workspace=server`.)*

---

### Option B — Live Dev Mode (Separate Terminals)

If you want hot-reload during development, open separate PowerShell windows (each activating `.venv` first):

#### Terminal 1 — Fast YOLOv8 Inference Engine (`http://127.0.0.1:5005`) — *Optional*
```powershell
cd "d:\EXAMS\sem 7\Roadsense"; . .\.venv\Scripts\Activate.ps1; python server/src/services/ai/yolo_inference.py --serve --port 5005
```

#### Terminal 2 — Backend API Server (`http://localhost:4000`)
```powershell
cd "d:\EXAMS\sem 7\Roadsense"; . .\.venv\Scripts\Activate.ps1; npm run dev:server
```
*Expected output includes:*
```text
[RoadSense] Server running on http://localhost:4000
[RoadSense DB] Connected to MongoDB
```

#### Terminal 3 — Frontend Web Client (`http://localhost:5173`)
```powershell
cd "d:\EXAMS\sem 7\Roadsense"; . .\.venv\Scripts\Activate.ps1; npm run dev:client
```
*Expected output:*
```text
  VITE v5.4.21  ready

  ➜  Local:   http://localhost:5173/
```

Open **`http://localhost:5173`** (or **`http://localhost:5173/history`** for the Public Pothole Library).

---

## 4. End-to-End Demo Walkthrough

```mermaid
flowchart LR
    A["1. Capture Photo (/capture)"] --> B["2. Full-Frame YOLOv8 (/analysis)"]
    B --> C["3. GPS & Mohali Boundary (/location)"]
    C --> D["4. Civic Routing (/routing)"]
    D --> E["5. Draft & Send Email (/complaint)"]
    E --> F["6. Public Pothole Library (/history)"]
    F --> G["7. 4-Gate Authority Closure & PII Purge"]
```

### Step 1–5: Submit a Report
1. Click **Report a Problem** (`/capture`) and upload a Mohali road photo (sample photos are stored outside the repo in `D:\EXAMS\sem 7\photos\photos with exif\pothholes\`).
2. Review full-frame YOLOv8 detection results on `/analysis` (uncropped image, detection count & confidence only).
3. Confirm EXIF GPS or drop a pin within **SAS Nagar (Mohali)** on `/location`.
4. Review the suggested channel (**Municipal Corporation SAS Nagar** or **Punjab PWD**) on `/routing`.
5. Choose a grievance draft style on `/complaint`, optionally opt in for a private email copy (`Send me a copy`), and send via Gmail SMTP (`onlydemo2112@gmail.com` in demo mode).

### Step 6–7: Public Pothole Library (`/history`) & Strict 4-Gate Authority Closure
1. Open **Public Library** (`/history`):
   - All Mohali reports appear anonymously across devices (`0` citizen emails and `0` installation IDs exposed).
   - Filter by area (`Sector 70`, `Phase 7`, `Airport Road PR-7`, or custom search) and status (`All`, `Open`, `Fixed / Resolved`).
   - Citizens/public users **cannot** close a ticket from the UI (`PATCH /api/reports/:id`, `POST /api/reports/:id/resolution`, and `POST /api/reports/:id/verify-resolution` return `403 AUTHORITY_ONLY_CLOSURE`).
2. Authority closure happens **only** when an inbound authority reply (`POST /api/email/sync-replies` or `/api/email/simulate-reply`) attaches an after-repair photo passing **all 4 server-side gates**:
   - **SHA-256 Uniqueness:** Distinct from the original damage photo (`IDENTICAL_EVIDENCE_REJECTED` if reused).
   - **Mandatory EXIF GPS:** Embedded EXIF GPS required (`AUTHORITY_EXIF_REQUIRED` if missing).
   - **Strict 20m Proximity:** Within `20m` of the reported pothole (`AUTHORITY_LOCATION_MISMATCH` if `> 20m`).
   - **Full-Frame YOLOv8 (`0` cavities):** Must show `0` potholes (`RESIDUAL_DAMAGE_DETECTED` if any cavities remain).
3. Once verified:
   - Status moves to `resolved` (`Fixed / Verified Resolved`) with **Before & After** photos shown side-by-side in the Public Pothole Library.
   - Citizen notification + after-repair proof is dispatched privately, and `emailTrace.reporterEmail` / `reporterBcc` are **permanently purged** from MongoDB.

---

## 5. Test, Lint, Typecheck & Build Commands

Run all automated quality gates with `.venv` activated:

```powershell
cd "d:\EXAMS\sem 7\Roadsense"
. .\.venv\Scripts\Activate.ps1

# 1. Typecheck (shared, server, client)
npm run typecheck

# 2. Lint (ESLint, 0 errors / 0 warnings)
npm run lint

# 3. Run all automated tests (32 suites: 202 server + 103 client = 305 tests)
npm test

# 4. Build production bundles (shared, server, client)
npm run build
```

---

## 6. Troubleshooting Cheat-Sheet

| Issue | Cause | Solution |
| :--- | :--- | :--- |
| `localhost:5173` says **Refused to Connect** | Running `npm run dev` on Windows only starts the backend (`&` waits sequentially in `cmd.exe`) | Start the frontend separately with `npm run dev:client`, or use `.\run-roadsense.ps1` |
| **Database is temporarily unavailable (`503`)** | Stale backend process started before `.env` / Atlas came online | Stop port `4000` and restart `npm run dev:server` (or `.\run-roadsense.ps1`) |
| `Activate.ps1 cannot be loaded` | PowerShell execution policy restriction | Run `Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass` |
| `Port 4000` or `5173` already in use | Background Node process still running | Stop it: `Get-Process -Id (Get-NetTCPConnection -LocalPort 4000).OwningProcess \| Stop-Process -Force` |
| `MongoDB connection timeout` / `querySrv ENOTFOUND` | Atlas paused, offline, or DNS SRV blocked | Resume MongoDB Atlas Cluster0 / check internet and `.env` + `server/.env` |
