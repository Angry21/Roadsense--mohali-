# System Architecture

## 1. Architecture style

RoadSense uses a simple three-layer architecture:

**Frontend**
- React + Vite + TypeScript
- Tailwind CSS
- browser camera/file input
- browser geolocation
- map display

**Backend**
- Node.js + Express + TypeScript
- validation
- AI provider adapter
- routing service
- complaint generation
- duplicate detection
- MongoDB persistence

**External services**
- Vision model provider
- OpenStreetMap-derived map/geocoding service if deliberately configured
- Official complaint channels opened by the user's device

---

# 2. Trust boundaries

### Browser → Backend
Untrusted.

Validate:
- file type;
- file size;
- request schema;
- strings;
- coordinates;
- enum values.

### Backend → AI provider
External dependency.

Never trust:
- JSON shape;
- descriptions;
- severity;
- hallucinated location;
- hallucinated authority.

### Backend → Routing registry
Trusted only to the extent that the registry is source-backed and versioned.

### Backend → MongoDB
Application-controlled but still validate before writes.

### Browser → Official portal/email
External handoff.

The app cannot claim successful submission unless the user explicitly records it.

---

# 3. Pipeline Architecture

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

### Component Topology

```text
                 ┌─────────────────────┐
                 │      Browser        │
                 │ React / Vite / TS   │
                 └──────────┬──────────┘
                            │ HTTPS
                            ▼
                 ┌─────────────────────┐
                 │   Express Server    │
                 │ validation / auth*  │
                 └──────┬─────┬────────┘
                        │     │
              ┌─────────┘     └──────────┐
              ▼                          ▼
      ┌───────────────┐          ┌───────────────┐
      │ AI Provider   │          │ MongoDB       │
      │ adapter       │          │ reports       │
      └───────────────┘          └───────────────┘
              │
              ▼
      Structured AI result

      Routing Registry
              │
              ▼
      Official channel
              │
              ▼
      User submits manually
```

`*` Authentication is deliberately omitted from MVP.

---

# 4. Service boundaries

## `ImageService`
Responsible for:
- validating image;
- normalizing orientation if needed;
- preserving complete frame;
- limiting size.

## `AIAnalysisService`
Responsible for:
- provider selection;
- prompt;
- schema validation;
- retries;
- timeout;
- normalizing output.

## `LocationService`
Responsible for:
- validating coordinate ranges;
- service-area check;
- address lookup only when deliberately enabled.

## `RoutingService`
Responsible for:
- source-backed registry;
- route selection;
- fallback;
- fail-closed behaviour.

## `DuplicateService`
Responsible for:
- spatial query;
- issue-type match;
- time window;
- status filtering.

## `ComplaintService`
Responsible for:
- deterministic template;
- AI description insertion only;
- sanitization;
- user-editable draft.

## `ReportService`
Responsible for:
- lifecycle transitions;
- persistence;
- reference ID.

---

# 5. Critical principle

AI must not control the routing system.

AI may say:
> “This appears to be a high-severity pothole.”

AI must not say:
> “Send this to XYZ officer at this email.”

The routing service owns the official channel.

---

# 6. Idempotency

Every analysis request should support a client-generated request ID.

If the same request is retried:
- do not create duplicate report records unnecessarily;
- reuse the existing processing result when safe.

---

# 7. Failure isolation

If AI fails:
- report remains saved as `needs_review` if possible.

If geolocation fails:
- report can remain as `unrouted`.

If routing fails:
- report remains `unrouted`.

If MongoDB fails:
- do not claim the report was saved.

If official portal cannot open:
- show the official URL as a user-action fallback.

---

# 8. No single point of hallucination

Every external fact follows:

**Source → Registry → Validated record → UI**

Not:

**LLM → UI**
