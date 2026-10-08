# REST API Contract

Base URL:
`/api`

All JSON APIs use:
`Content-Type: application/json`

---

## POST /api/analyze

Multipart:
- `image`
- `requestId`

Response:

```json
{
  "ok": true,
  "analysis": {
    "image_quality": "acceptable",
    "assessment": "damaged",
    "damage_type": "pothole",
    "severity": "high",
    "description": "...",
    "reason": "..."
  },
  "meta": {
    "provider": "configured-provider",
    "model": "configured-model",
    "schemaVersion": "1.0"
  }
}
```

Errors:
- 400 invalid image
- 413 image too large
- 422 AI schema failure
- 503 provider unavailable

---

## POST /api/route

Request:

```json
{
  "latitude": 30.7046,
  "longitude": 76.7179,
  "accuracyMeters": 12
}
```

Response:

```json
{
  "status": "routed",
  "authority": {
    "id": "mc-mohali-general",
    "name": "Municipal Corporation SAS Nagar"
  },
  "reason": "...",
  "source": {
    "url": "...",
    "verifiedAt": "..."
  }
}
```

Unrouted response:

```json
{
  "status": "unrouted",
  "reason": "Location could not be safely matched."
}
```

---

## POST /api/reports

Persists a completed report draft and runs automated rule-based duplicate detection.

Headers:
- `Content-Type: application/json`
- `X-RoadSense-Installation-Id: <uuid>` (device identifier for local history scoping)
- `X-Request-Id: <uuid>` (optional)

Request Body (`ReportCreateRequest`):
```json
{
  "image": {
    "fileName": "road_pothole_frame.jpg",
    "mimeType": "image/jpeg",
    "sizeBytes": 2048500,
    "width": 1920,
    "height": 1080
  },
  "location": {
    "latitude": 30.7046,
    "longitude": 76.7179,
    "accuracyMeters": 12,
    "capturedAt": "2026-10-07T12:00:00.000Z"
  },
  "ai": {
    "analysis": {
      "image_quality": "acceptable",
      "assessment": "damaged",
      "damage_type": "pothole",
      "severity": "high",
      "description": "Deep circular pothole visible in traffic lane.",
      "reason": "Clear surface cavity exposing road substrate."
    },
    "meta": {
      "provider": "openai-vision",
      "model": "gpt-4o",
      "schemaVersion": "1.0",
      "promptVersion": "1.0"
    }
  },
  "routing": {
    "status": "routed",
    "route": {
      "authorityId": "mc-mohali-general",
      "authorityName": "Municipal Corporation SAS Nagar (Mohali)",
      "channel": {
        "type": "portal",
        "label": "Online Grievance Portal",
        "url": "https://e-nigam.punjab.gov.in/Home/ContactUs?mcid=1001"
      }
    },
    "source": {
      "sourceId": "S-001",
      "sourceUrl": "https://e-nigam.punjab.gov.in/Home/ContactUs?mcid=1001",
      "verifiedAt": "2026-10-07",
      "registryVersion": "1.0"
    },
    "reason": "Within supported Mohali municipal boundary.",
    "limitations": [
      "This suggestion does not prove exact road ownership."
    ]
  }
}
```

Response Body (`ReportCreateResponse`):
```json
{
  "ok": true,
  "reportId": "RS-MHL-MUYDH04A-B9DF37",
  "status": "complaint_ready",
  "duplicate": {
    "isPossibleDuplicate": false,
    "matchedReportId": null,
    "distanceMeters": null,
    "reason": "No recent nearby report with the same damage type was found."
  },
  "requestId": "5a9d80f1-4f9e-4b72-8821-2ef3e07d0792"
}
```

Errors:
- `400 BAD_REQUEST`: Malformed JSON or missing required fields (`IMG_REQUIRED`, `AI_REQUIRED`, `ROUTING_REQUIRED`).
- `503 DB_UNAVAILABLE`: MongoDB connection unavailable.

---

## GET /api/reports

Returns report history scoped to the calling installation.

Headers:
- `X-RoadSense-Installation-Id: <uuid>` (required for device isolation)

Response Body (`ReportHistoryResponse`):
```json
{
  "ok": true,
  "reports": [
    {
      "reportId": "RS-MHL-MUYDH04A-B9DF37",
      "createdAt": "2026-10-07T12:00:00.000Z",
      "location": {
        "latitude": 30.7046,
        "longitude": 76.7179,
        "accuracyMeters": 12
      },
      "ai": {
        "assessment": "damaged",
        "damageType": "pothole",
        "severity": "high",
        "description": "Deep circular pothole visible in traffic lane."
      },
      "routingStatus": "routed",
      "suggestedAuthorityName": "Municipal Corporation SAS Nagar (Mohali)",
      "duplicate": {
        "isPossibleDuplicate": false,
        "matchedReportId": null,
        "distanceMeters": null,
        "reason": "No recent nearby report with the same damage type was found."
      },
      "status": "complaint_ready"
    }
  ],
  "requestId": "8f31b2c4-72a1-432d-9442-7a4cb882751e"
}
```

---

## GET /api/reports/:id

Returns full details for a single report.

Response Body (`ReportDetailResponse`):
```json
{
  "ok": true,
  "report": {
    "reportId": "RS-MHL-MUYDH04A-B9DF37",
    "createdAt": "2026-10-07T12:00:00.000Z",
    "updatedAt": "2026-10-07T12:00:00.000Z",
    "image": {
      "fileName": "road_pothole_frame.jpg",
      "mimeType": "image/jpeg",
      "sizeBytes": 2048500,
      "width": 1920,
      "height": 1080
    },
    "location": {
      "latitude": 30.7046,
      "longitude": 76.7179,
      "accuracyMeters": 12,
      "capturedAt": "2026-10-07T12:00:00.000Z"
    },
    "ai": { ... },
    "routing": { ... },
    "duplicate": { ... },
    "status": "complaint_ready"
  },
  "requestId": "9c102a4b-91f8-4521-9871-3cb721a8d052"
}
```

Errors:
- `400 BAD_REQUEST`: Invalid report ID format.
- `404 REPORT_NOT_FOUND`: Report not found.
- `503 DB_UNAVAILABLE`: Database unavailable.

---

## PATCH /api/reports/:id

Update complaint draft, mark channel handoff, confirm user submission, or record official reference ID.

Headers:
- `X-RoadSense-Installation-Id: <uuid>` (required for device isolation)
- `X-Request-ID: <uuid>` (optional client tracing ID)

Request Body (`ReportPatchRequest`):
```json
{
  "status": "review | handoff_opened | submitted_by_user | reference_recorded | cancelled",
  "complaint": {
    "subject": "Road Damage Complaint – Pothole",
    "body": "Dear Sir/Madam, ...",
    "locationNote": "Near Phase 7 Market"
  },
  "submission": {
    "channelType": "portal",
    "handoffOpenedAt": "2026-10-07T12:00:00.000Z",
    "submittedAt": "2026-10-07T12:05:00.000Z",
    "submissionMethod": "portal",
    "submissionConfirmedByUser": true,
    "referenceId": "MC-MHL-2026-9812",
    "referenceRecordedAt": "2026-10-07T12:06:00.000Z"
  }
}
```

Response Body (`ReportPatchResponse`):
```json
{
  "ok": true,
  "reportId": "RS-MHL-MUYDH04A-B9DF37",
  "status": "reference_recorded",
  "complaint": { ... },
  "submission": { ... },
  "requestId": "9c102a4b-91f8-4521-9871-3cb721a8d052"
}
```

Validation & Lifecycle Rules:
- Status transitions are validated strictly via `canTransition(currentStatus, nextStatus)`.
- Client CANNOT modify: `reportId`, `image`, `location`, `ai`, `routing`, `duplicate`, `installationId`, `createdAt`.
- Scoped strictly to calling installation ID (`X-RoadSense-Installation-Id`). Attempting to patch another installation's report returns `404 REPORT_NOT_FOUND`.

Errors:
- `400 BAD_REQUEST`: Empty patch body, illegal status transition, or invalid field types.
- `404 REPORT_NOT_FOUND`: Report does not exist or belongs to another installation.
- `503 DB_UNAVAILABLE`: Database temporarily disconnected (fail-closed).

---

# API conventions

Every error:

```json
{
  "ok": false,
  "error": {
    "code": "ROUTE_UNAVAILABLE",
    "message": "We could not determine a safe official route."
  },
  "requestId": "..."
}
```

Never return stack traces in production.
