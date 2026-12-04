# RoadSense – Mohali: Getting Started & Execution Guide

A comprehensive guide for starting, running, and demonstrating the **RoadSense – Mohali** civic road reporting platform.

---

## 1. Quick Architecture Overview

- **Frontend (`@roadsense/client`)**: React 18, Vite, Tailwind CSS, Leaflet mapping. Runs on `http://localhost:5173`.
- **Backend (`@roadsense/server`)**: Node.js, Express, TypeScript, Mongoose. Runs on `http://localhost:4000`.
- **Shared (`@roadsense/shared`)**: Shared validation schemas, dynamic complaint templates, and authority response formats.
- **AI Vision Engine**: Local YOLOv8 inference (`server/models/pothole_yolov8.pt`) executed via Python in `.venv`.
- **Database**: Live MongoDB Atlas cluster (`Cluster0`).
- **Email Pipeline**: Dispatches complaints from `pangelenepangelene@gmail.com` to demo mailbox `onlydemo2112@gmail.com`, forwards citizen copies, and tracks official authority replies.

---

## 2. Prerequisites Checklist

Ensure the following are installed and configured:
1. **Windows PowerShell** (or PowerShell Core).
2. **Node.js**: v20+ or v22+.
3. **Python Virtual Environment (`.venv`)**: Located in the project root (`d:\EXAMS\sem 7\Roadsense\.venv`) containing `torch` and `ultralytics`.

> [!IMPORTANT]
> **Mandatory Command Rule**: Always activate the Python virtual environment in your PowerShell terminal before launching commands:
> ```powershell
> . .\.venv\Scripts\Activate.ps1
> ```

---

## 3. How to Start the Application

### Single Command to Run Everything (Recommended)

Run this one command in Windows PowerShell to activate `.venv` and launch the **YOLOv8 Inference Microservice** (`http://127.0.0.1:5005`), **Backend API Server** (`http://localhost:4000`), and **Frontend Web App** (`http://localhost:5173`), then automatically open the app in your browser:

```powershell
cd "d:\EXAMS\sem 7\Roadsense"; . .\.venv\Scripts\Activate.ps1; .\run-roadsense.ps1
```

*(Alternatively, double-click `start-roadsense.bat` in File Explorer — it invokes the same script with execution policy bypass enabled.)*

> [!NOTE]
> Avoid `npm run dev` on Windows: npm executes `"&"` via `cmd.exe` sequentially, which keeps the terminal blocked on the backend server and never launches the frontend or YOLO daemon. Always use the single command above (`.\run-roadsense.ps1`) or the separate terminal commands below.

---

### Manual Start (Three Separate Terminals)

If you prefer running each service manually in its own PowerShell window:

#### Terminal 1 — Fast YOLOv8 Inference Engine
```powershell
cd "d:\EXAMS\sem 7\Roadsense"
. .\.venv\Scripts\Activate.ps1
python server/src/services/ai/yolo_inference.py --serve --port 5005
```

#### Terminal 2 — Backend API Server
```powershell
cd "d:\EXAMS\sem 7\Roadsense"
. .\.venv\Scripts\Activate.ps1
npm run start --workspace=server
```
*(Or `npm run dev:server` during active backend development.)*

#### Terminal 3 — Frontend Web Client
```powershell
cd "d:\EXAMS\sem 7\Roadsense"
. .\.venv\Scripts\Activate.ps1
npm run dev:client
```
*Expected output:*
```text
  VITE v5.4.21  ready in ~400 ms

  ➜  Local:   http://localhost:5173/
  ➜  Network: use --host to expose
```

---

## 4. End-to-End Demo Walkthrough

Once both servers are running, open your browser to **`http://localhost:5173`**.

```mermaid
flowchart LR
    A["1. Capture / Upload Photo"] --> B["2. Local YOLOv8 AI Analysis"]
    B --> C["3. Location & Mohali Boundary Check"]
    C --> D["4. Civic Routing (MC / PWD)"]
    D --> E["5. Dynamic Complaint Selection"]
    E --> F["6. Send via pangelenepangelene@gmail.com"]
    F --> G["7. History & Simulate Govt Reply"]
```

### Step 1: Capture or Upload Evidence
1. On the homepage, click **"Report Road Damage"** (or navigate to `/capture`).
2. Upload any road damage photograph (e.g. sample image at `d:\EXAMS\sem 7\ph\our-national-pothole-is-here-v0-ws6aeb8ad9j11.webp` or any image of a pothole).
3. The application validates image resolution and checks for embedded EXIF GPS tags. Click **"Analyze Image →"**.

### Step 2: Real Local YOLOv8 AI Analysis
1. Watch the local YOLOv8 neural network perform inference on your device.
2. The detected potholes appear highlighted with confidence percentages (e.g. *92.4%*) and bounding boxes.
3. Click **"Continue to Location →"**.

### Step 3: Location Pin & Mohali Service Area Check
1. If the photo had GPS, coordinates are pre-filled. Otherwise, click on the interactive map to drop a pin within **SAS Nagar (Mohali)**.
2. The system verifies whether the coordinate falls within the Mohali municipal boundary polygon.
3. Click **"Confirm Location →"**.

### Step 4: Official Civic Routing
1. The routing engine checks the municipal registry and assigns the responsible body:
   - **Municipal Corporation SAS Nagar (Mohali)** (internal sectors)
   - **Punjab Public Works Department (PWD)** (arterial/highways)
2. Click **"Review Complaint Draft →"**.

### Step 5: Dynamic Complaint Review & Format Selection
1. Observe the **Evidence Summary Card** showing the photo thumbnail, road issue, location coordinates, and assigned authority.
2. Notice the **Draft Style & Grievance Format** selector:
   - Click **`🛡️ Standard`**: Balanced, respectful municipal grievance.
   - Click **`⚠️ Urgent Safety`**: Highlights two-wheeler skid hazards, sudden swerving collisions, and rapid rain erosion.
   - Click **`🏛️ Formal Petition`**: Administrative language requesting physical engineering verification by a Junior Engineer.
   - Click **`🚗 Vehicle & Transit`**: Focuses on wheel rim bending, tire damage, and traffic bottlenecks.
3. Click **`🎲 Shuffle Claims`** to permute formal salutations, claims, and prayers on the fly.
4. Check **`[x] Send me a copy of this complaint`** and enter your email address.
5. Notice the verified email route banner:
   - **From:** `RoadSense Mohali <pangelenepangelene@gmail.com>`
   - **To:** `onlydemo2112@gmail.com` (Demo Authority Inbox)
6. Click **"Send Complaint →"**.

### Step 6: Confirmation & Reference ID
1. Your complaint is submitted with a canonical tracking reference:
   `RS-MHL-YYYYMMDD-XXXXXX`.
2. Click **"View My Reports"** (or open `/history`).

### Step 7: Civic Audit Timeline & Simulate Government Reply
1. Click **"Show details ▼"** on your submitted report.
2. Observe the full audit trail:
   - *Optical Detection (pothole_yolov8.pt)*
   - *Authority Recipient (`onlydemo2112@gmail.com`)*
   - *Thread Reference ID*
3. Click **"📨 Simulate Government Reply"**:
   - The system simulates an official reply from the municipal authority.
   - If citizen copy was checked, RoadSense forwards an email notification stating:
     `Official Government Response – RoadSense Update – RS-MHL-XXXXXXXX`
     *"Dear Citizen, This is an official reply from the government authority regarding your RoadSense road damage report..."*
   - The UI immediately badges the response with `DEMO RESPONSE / TEST MODE` for full transparency.

---

## 5. Verification & Testing Commands

To verify the entire monorepo before demonstrations:

```powershell
# 1. Activate Environment
. .\.venv\Scripts\Activate.ps1

# 2. Run All 31 Test Suites (196 Server tests + 102 Client tests = 298 passing)
npm test

# 3. Verify TypeScript Types Across Shared, Server, Client
npm run typecheck

# 4. Verify ESLint Code Standards
npm run lint

# 5. Build Production Bundles
npm run build
```

---

## 6. Common Troubleshooting

| Issue | Cause | Solution |
| :--- | :--- | :--- |
| `Activate.ps1 cannot be loaded` | PowerShell execution policy restricted | Run `Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass` in your session. |
| `Port 4000 already in use` | Previous server process still running | Run `Get-Process -Id (Get-NetTCPConnection -LocalPort 4000).OwningProcess \| Stop-Process -Force` in PowerShell. |
| `MongoDB connection timeout` / `querySrv ENOTFOUND` | Atlas cluster unavailable/paused, DNS SRV blocked, or IP not whitelisted | Switch `MONGODB_URI=mongodb://localhost:27017/roadsense` (e.g. local Docker `mongo:8`) in `.env` and `server/.env`, or update `MONGODB_URI` to an active Atlas cluster with `0.0.0.0/0` whitelisted. |
| `YOLO inference timeout` | Heavy CPU load on older hardware | Increase `AI_TIMEOUT_MS=30000` in `server/.env` if needed. |
