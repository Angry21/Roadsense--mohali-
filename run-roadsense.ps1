# Temporarily allow script execution in current process
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass -Force -ErrorAction SilentlyContinue

# Set location to project directory
Set-Location -Path $PSScriptRoot

# Activate environment
if (Test-Path ".\.venv\Scripts\Activate.ps1") {
    . .\.venv\Scripts\Activate.ps1
}

Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host " Starting RoadSense - Mohali (Live Demonstration)" -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan

# 1. Start Local Fast YOLO Inference Microservice (Port 5005)
Write-Host "[1/4] Launching Local YOLOv8 Pothole Engine on http://127.0.0.1:5005..." -ForegroundColor Magenta
Start-Process powershell -ArgumentList "-NoProfile", "-ExecutionPolicy", "Bypass", "-NoExit", "-Command", "cd '$PSScriptRoot'; Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass -Force; if (Test-Path '.\.venv\Scripts\Activate.ps1') { . .\.venv\Scripts\Activate.ps1 }; Write-Host 'RoadSense Local YOLO Engine (Port 5005)' -ForegroundColor Magenta; python server/src/services/ai/yolo_inference.py --serve --port 5005"

# 2. Start Backend in a dedicated PowerShell window with ExecutionPolicy Bypass
Write-Host "[2/4] Launching Backend API Server on http://localhost:4000..." -ForegroundColor Yellow
Start-Process powershell -ArgumentList "-NoProfile", "-ExecutionPolicy", "Bypass", "-NoExit", "-Command", "cd '$PSScriptRoot'; Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass -Force; if (Test-Path '.\.venv\Scripts\Activate.ps1') { . .\.venv\Scripts\Activate.ps1 }; Write-Host 'RoadSense Backend API Server (Port 4000)' -ForegroundColor Cyan; npm.cmd run start --workspace=server"

# 3. Start Frontend in a dedicated PowerShell window with ExecutionPolicy Bypass
Write-Host "[3/4] Launching Frontend Web App on http://localhost:5173..." -ForegroundColor Green
Start-Process powershell -ArgumentList "-NoProfile", "-ExecutionPolicy", "Bypass", "-NoExit", "-Command", "cd '$PSScriptRoot'; Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass -Force; if (Test-Path '.\.venv\Scripts\Activate.ps1') { . .\.venv\Scripts\Activate.ps1 }; Write-Host 'RoadSense Frontend Client (Port 5173)' -ForegroundColor Green; npm.cmd run dev --workspace=client"

# 4. Wait for services to boot and open browser
Write-Host "[4/4] Opening browser at http://localhost:5173..." -ForegroundColor Green
Start-Sleep -Seconds 3
Start-Process "http://localhost:5173"

Write-Host "RoadSense is running! Keep the PowerShell service windows open during your demo." -ForegroundColor Cyan
