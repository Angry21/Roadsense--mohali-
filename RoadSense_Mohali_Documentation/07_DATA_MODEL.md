# Data Model (Milestone 5 Implementation)

## 1. Mongoose Report Document Schema

The report persistence layer uses Mongoose with strict schema validation and GeoJSON support.

```ts
interface IReportDocument extends Document {
  reportId: string;           // Format: RS-MHL-[A-Za-z0-9-]+ (e.g. RS-MHL-MUYDH04A-B9DF37)
  installationId: string;     // Local device/browser identifier for history isolation
  status: ReportStatus;       // 'complaint_ready' | 'duplicate' | 'unrouted' | etc.

  image: {
    fileName: string;
    mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
    sizeBytes: number;
    width: number;
    height: number;
  };

  // GeoJSON Point representation: strictly [longitude, latitude]
  location?: {
    type: 'Point';
    coordinates: [number, number]; // [longitude, latitude]
  };
  locationAccuracyMeters?: number;
  locationCapturedAt?: Date;

  ai: {
    imageQuality: 'acceptable' | 'degraded' | 'unusable';
    assessment: 'damaged' | 'undamaged' | 'ambiguous';
    damageType: 'pothole' | 'crack' | 'erosion' | 'debris' | 'flooding' | 'other' | null;
    severity: 'low' | 'medium' | 'high' | 'unknown' | null;
    description: string;
    reason: string;
    provider: string;
    model: string;
    schemaVersion: string;
    promptVersion: string;
  };

  routing: {
    status: 'routed' | 'unrouted';
    authorityId?: string;
    authorityName?: string;
    channel?: {
      type: string;
      label: string;
      url?: string;
      value?: string;
    };
    source?: {
      sourceId: string;
      sourceUrl: string;
      verifiedAt: string;
      registryVersion: string;
    };
    reason?: string;
    limitations?: string[];
  };

  // Automated duplicate detection result
  duplicate: {
    isPossibleDuplicate: boolean;
    matchedReportId: string | null;
    distanceMeters: number | null;
    reason: string;
  };

  // Civic complaint draft (Milestone 6)
  complaint?: {
    subject: string;
    body: string;
    locationNote?: string;
    templateVersion: string;
    generatedAt: string;
    isEdited?: boolean;
    editedAt?: string;
  };

  // Official submission handoff & tracking (Milestone 6)
  submission?: {
    channelType: 'portal' | 'email' | 'phone' | 'whatsapp' | 'in_person' | 'other';
    handoffOpenedAt?: string;
    submittedAt?: string;
    submissionMethod?: 'portal' | 'email' | 'phone' | 'whatsapp' | 'in_person' | 'other';
    submissionConfirmedByUser?: boolean;
    referenceId?: string;
    referenceRecordedAt?: string;
  };

  createdAt: Date;
  updatedAt: Date;
}
```

---

## 2. GeoJSON & Coordinate Order Invariant

**CRITICAL INVARIANT:**
GeoJSON specification (RFC 7946) requires coordinates in `[longitude, latitude]` order.
Web Geolocation APIs return `(latitude, longitude)`.

During persistence, RoadSense converts:
```ts
coordinates: [location.longitude, location.latitude]
```
For proximity calculations via MongoDB `$near` queries or Haversine fallback, coordinate order is preserved rigorously.

---

## 3. Database Indexes

```ts
reportSchema.index({ reportId: 1 }, { unique: true });
reportSchema.index({ location: '2dsphere' }, { sparse: true });
reportSchema.index({ installationId: 1, createdAt: -1 });
reportSchema.index({ 'ai.damageType': 1, createdAt: -1, status: 1 });
```

---

## 4. Rule-Based Duplicate Detection

A report candidate is evaluated as a **Possible Duplicate** if:
1. Proximity: Distance is within **30 metres** (calculated via MongoDB 2dsphere spherical geometry or Haversine formula).
2. Time window: Created within the previous **30 days**.
3. Damage type match: Candidate has the exact same `ai.damageType`.
4. Status check: Candidate report is NOT closed (`reference_recorded`) and NOT cancelled (`cancelled`).

**Explainable Terminology Invariant:**
RoadSense strictly uses the terms **"Possible duplicate"** or **"Potential duplicate"**, and NEVER "Confirmed duplicate".

---

## 5. Storage & Privacy Invariants

1. **No Binary/Base64 Image in DB:** Only image evidence metadata (`fileName`, `mimeType`, `sizeBytes`, `width`, `height`) is stored in the database document.
2. **Device Isolation:** Reports are scoped to `X-RoadSense-Installation-Id`. This is a non-authenticated convenience mechanism for college MVP scope.
3. **No Auth / No Passwords:** In keeping with college MVP scope, user authentication and public report feeds are omitted.
4. **Fail-Closed Resilience:** If MongoDB is offline, persistence fails closed (`503 DB_UNAVAILABLE`) without hanging or leaking internal stack traces. Unrouted reports can be saved without error.
