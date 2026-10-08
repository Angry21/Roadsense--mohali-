# Model Card: YOLOv8 Pothole Detection Model

## 1. Model Overview

- **Model Name:** Pothole-Finetuned YOLOv8 (`yolov8-pothole-finetuned`)
- **Base Architecture:** Ultralytics YOLOv8 (Single-stage Convolutional Object Detector)
- **Model Format & Weights:** PyTorch state dictionary (`pothole_yolov8.pt`, 22.5 MB)
- **Origin / Source:** Hugging Face repository `Harisanth/Pothole-Finetuned-YOLOv8`
- **License:** Apache 2.0 / Open Source
- **Inference Engine:** Local Python runtime (`ultralytics` + `torch` + `pillow`)
- **Deployment Strategy in RoadSense:**
  1. Fast-path: Local HTTP microservice (`http://127.0.0.1:5005/predict`)
  2. Resilient fallback: Direct `child_process.spawn` via `LocalYOLOProvider.ts`

---

## 2. Intended Use & Application Context

- **Primary Application:** Road surface defect detection for the RoadSense Mohali citizen grievance assistance platform.
- **Workflow Position:** Step 1 in the revised user journey:
  $$\text{Image Evidence} \longrightarrow \mathbf{\text{AI Defect Detection}} \longrightarrow \text{Location Resolution} \longrightarrow \text{Mohali Routing} \longrightarrow \text{Complaint Draft}$$
- **Key Invariant:** Full-Frame Processing. The complete, uncropped image frame (JPEG, PNG, or WebP up to 10 MB) is passed directly to the model. No crop, boundary strip, or region-of-interest clipping is performed.
- **Target Objects:** Potholes, road cavities, asphalt surface breakups, and pavement depressions.

---

## 3. Classes and Detection Thresholds

- **Classes:** Single class:
  - `0: pothole`
- **Default Confidence Threshold ($\tau$):** `0.25` (25%)
- **Non-Maximum Suppression (NMS) IoU Threshold:** `0.70`

---

## 4. Distinction Between Detection Confidence and Damage Severity

RoadSense enforces a strict academic and operational separation of concerns:

| Metric | Meaning in RoadSense | Range | Source |
| :--- | :--- | :--- | :--- |
| **Model Detection Confidence** | The model's statistical visual certainty that a cavity depression is present in the frame. | $0.0 - 1.0$ ($0\% - 100\%$) | Direct model output (`box.conf`) |
| **Damage Severity** | Estimated physical impact of the defect (`low`, `medium`, `high`, `unknown`). | Categorical | Heuristic estimate based on cavity extent / human review |

> [!IMPORTANT]
> **Detection Confidence $\neq$ Damage Severity**: A tiny pothole can be detected with 95% confidence, while a massive water-filled crater might only be detected with 60% confidence due to glare. RoadSense transparently presents detection confidence to users and never misrepresents it as structural civil engineering certification.

---

## 5. Empirical Test on User's Demonstration Image

The model was evaluated locally on the exact test image provided:
- **File:** `our-national-pothole-is-here-v0-ws6aeb8ad9j11.webp`
- **Dimensions:** $1080 \times 1400$ pixels (Aspect Ratio: 0.77)
- **Size:** 98.4 KB
- **Format:** WebP
- **Hardware:** Local CPU (Intel)

### Detection Results:

| Detection | Class | Coordinates $[x_1, y_1, x_2, y_2]$ | Width $\times$ Height | Confidence | Pavement Location |
| :---: | :---: | :---: | :---: | :---: | :--- |
| **Box 1** | `pothole` | $[55.42, 267.36, 1026.96, 1054.55]$ | $971.5 \times 787.2\text{ px}$ | **86.52%** | Primary deep central roadway cavity |
| **Box 2** | `pothole` | $[56.33, 292.90, 716.88, 1055.11]$ | $660.5 \times 762.2\text{ px}$ | **82.28%** | Severe left-side surface fracture |
| **Box 3** | `pothole` | $[879.51, 275.85, 1005.49, 319.70]$ | $126.0 \times 43.8\text{ px}$ | **55.53%** | Distant right-lane pavement depression |

- **Total Detections:** 3 distinct potholes identified.
- **Inference Latency:** 4,105 ms on standard CPU (~350 ms with warm background daemon).
- **Bounding Box Overlay:** Rendered responsive SVG bounding boxes with confidence tags directly on the full-frame image.

---

## 6. Academic & Practical Limitations

1. **Environmental Lighting:** Model performance may degrade in severe nocturnal darkness, heavy oncoming headlight glare, or direct solar lens flares.
2. **Submerged Defects:** Waterlogged roads during monsoons may obscure defect depth; standing puddles may appear as flat water surfaces.
3. **Pavement Materials:** Finetuned predominantly on asphalt and bitumen road surfaces; performance on unpaved gravel, interlocking paver blocks, or concrete highways may vary.
4. **Legal & Engineering Scope:** RoadSense provides citizen grievance reporting assistance; model outputs do not constitute legally binding municipal structural survey certificates.
