# Data Provenance & Source Registry

## Principle

Every externally sourced fact must answer:

1. Where did it come from?
2. When was it verified?
3. What exactly does it prove?
4. What does it NOT prove?
5. What happens if the source changes?

---

# Source S-001

Name:
Municipal Corporation SAS Nagar official page

URL:
https://e-nigam.punjab.gov.in/Home/ContactUs?mcid=1001

Use:
- official municipal identity/contact/service information.

Does not prove:
- ownership of every Mohali road.

---

# Source S-002

Name:
Mohali Citizen Charter

URL:
https://www.mcmohali.punjab.gov.in/SecureFileStructure/Mohali/CITIZENCHARTER.pdf

Use:
- municipal grievance mechanisms;
- complaint centre;
- toll-free number;
- grievance registration process.

Current documented toll-free:
`1800-137-0007`

Does not prove:
- current operational status forever;
- exact responsibility for every road.

---

# Source S-003

Name:
Punjab Local Government official contact page

URL:
https://e-nigam.punjab.gov.in/LGContact/ContactUs

Use:
- state grievance channels.

Current listed:
- mSewa
- WhatsApp 87509-75975
- helpline 1800-1800-0172
- pgrs.lg@punjab.gov.in

---

# Source S-004

Name:
Punjab digital citizen information

URLs:
https://digi.punjab.gov.in/privacy-policy
https://digi.punjab.gov.in/about

Use:
- Connect Punjab / citizen-service ecosystem references.

---

# Source S-005

Name:
OpenStreetMap / Nominatim

Use:
- map display;
- optional reverse geocoding.

Important:
The public Nominatim service has strict usage requirements. Heavy use is prohibited, applications must identify themselves, attribution is required, and the service should not be treated as an unrestricted generic geocoding backend. For a student MVP, keep usage small, user-triggered, cached, and replaceable. See:
https://operations.osmfoundation.org/policies/nominatim/

OSM tile use also has separate requirements:
https://operations.osmfoundation.org/policies/tiles/

---

# Source S-006

Name:
Pothole Reporter

URL:
https://github.com/coding-parrot/pothole-reporter

Use:
- related work;
- architectural inspiration;
- comparison.

RoadSense must not claim the upstream workflow was invented by the student.

---

# Provenance object

```json
{
  "sourceId": "S-002",
  "url": "https://...",
  "verifiedAt": "2026-10-07",
  "value": "1800-137-0007",
  "proves": "MC SAS Nagar grievance toll-free mechanism",
  "doesNotProve": "current availability forever or exact road ownership"
}
```
