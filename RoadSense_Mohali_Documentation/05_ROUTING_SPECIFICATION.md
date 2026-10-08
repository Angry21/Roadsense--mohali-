# Mohali Routing Specification

## 1. Routing philosophy

RoadSense is not a legal road-ownership engine.

The MVP should answer:

> Which verified official complaint channel can the user use from this location?

It should not answer:

> Which exact engineer/contractor legally owns this road?

unless a future authoritative dataset supports that claim.

---

# 2. Registry

Store routing data in:

`data/mohali-authorities.json`

Each record should include:

```json
{
  "id": "mc-mohali-general",
  "name": "Municipal Corporation SAS Nagar",
  "scope": {
    "city": "SAS Nagar / Mohali",
    "state": "Punjab",
    "country": "India"
  },
  "channels": [
    {
      "type": "portal",
      "label": "Official grievance portal",
      "url": "https://...",
      "sourceUrl": "https://...",
      "verifiedAt": "YYYY-MM-DD"
    }
  ],
  "notes": "General municipal grievance route; exact road ownership is not guaranteed."
}
```

---

# 3. Source-backed records

Current baseline sources:

### Municipal Corporation SAS Nagar
Official page:
`https://e-nigam.punjab.gov.in/Home/ContactUs?mcid=1001`

### Mohali Citizen Charter
`https://www.mcmohali.punjab.gov.in/SecureFileStructure/Mohali/CITIZENCHARTER.pdf`

Current charter evidence includes:
- complaint centre;
- toll-free `1800-137-0007`;
- computerized grievance registration;
- unique complaint ID;
- SMS acknowledgement;
- municipal services such as sanitation, street light, water supply, sewerage and encroachment.

### Punjab Local Government
`https://e-nigam.punjab.gov.in/LGContact/ContactUs`

Current page lists:
- mSewa grievance portal;
- WhatsApp `87509-75975`;
- helpline `1800-1800-0172`;
- `pgrs.lg@punjab.gov.in`.

These values are reference data and must be reverified before release.

---

# 4. Routing algorithm

### Step 1
Validate coordinates.

### Step 2
Check whether coordinates are inside configured supported Mohali area.

### Step 3
If yes, load municipal route.

### Step 4
Expose official fallback route.

### Step 5
If boundary cannot be validated:
`unrouted`.

---

# 5. Fail-closed examples

If:
- GPS unavailable;
- boundary data missing;
- source registry malformed;
- source verification expired;
- channel URL invalid;

then do not invent a route.

Show:
> We could not safely determine the route. Please choose an official channel manually.

---

# 6. No geocoder authority inference

A reverse geocoder may return:
> “Sector 68, Mohali”

That does not prove:
- MC owns the road;
- PWD owns the road;
- a contractor is responsible.

Geocoder output can be display text only.

---

# 7. Versioning

Registry fields:
- `registryVersion`
- `verifiedAt`
- `sourceUrl`
- `sourceHash` if practical

Every stored report should preserve the routing version used.

---

# 8. Routing explanation

Every route displayed to the user should include:

**Why this route?**
> Your coordinates are inside the supported Mohali municipal service area.

**Source**
> Municipal Corporation SAS Nagar official source.

**Limit**
> This does not prove exact road ownership.

This is a major trust feature.
