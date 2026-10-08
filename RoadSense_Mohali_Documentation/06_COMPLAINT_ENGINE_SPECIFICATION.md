# Complaint Engine Specification

## 1. Goal

Turn validated report information into a useful complaint draft.

The complaint must be:
- factual;
- concise;
- editable;
- evidence-backed;
- free of unsupported accusations.

---

# 2. Inputs

Required:
- damage type;
- severity;
- description;
- capture date/time;
- coordinates;
- selected official channel.

Optional:
- address;
- user note;
- image filename;
- reference to map URL.

---

# 3. Subject template

Example:

`Road Damage Complaint – Pothole at [Location]`

Do not include:
- “negligence”;
- “corruption”;
- contractor name;
- legal threats;

unless explicitly supplied by the user and appropriate to their wording.

---

# 4. Body template

```text
Subject: Road Damage Complaint – [Damage Type]

Dear Sir/Madam,

I would like to report visible road damage at the following location:

Location: [address/location]
Latitude: [lat]
Longitude: [lon]
Date observed: [date/time]

Observed issue:
[AI/user-reviewed description]

Severity:
[severity]

I have attached a photograph showing the reported road condition.

Kindly review the location and take appropriate action if the issue falls
within your jurisdiction.

Regards,
[optional user name]
```

---

# 5. Truth constraints

Never state:
- “The road belongs to X” unless proven.
- “Contractor X is responsible” unless proven.
- “This violates law Y” unless legally reviewed.
- “The authority has received this complaint” before user confirms submission.
- “Complaint number is X” unless user entered it.

---

# 6. User editing

The complaint body is not immutable.

Store:
- generated version;
- user-edited version;
- editedAt.

Do not regenerate automatically after every keystroke.

---

# 7. Handoff states

`draft`
→ `reviewed`
→ `handoff_opened`
→ `submitted_by_user`
→ `reference_recorded`

Important:
`handoff_opened` ≠ `submitted_by_user`

---

# 8. Email

For browser MVP:
- generate a `mailto:` link;
- prefill subject/body;
- explain attachment limitation if browser cannot attach automatically;
- provide the image filename for manual attachment.

For Android later:
- use native share/email intent to include the image.

---

# 9. Portal

Open only an official, source-backed URL.

Show copy buttons for:
- subject;
- complaint body;
- latitude;
- longitude;
- address.

Do not automate form submission.

---

# 10. Milestone 6 Implementation & Invariant Verification

Milestone 6 implementation completed:
- Deterministic civic complaint generation engine (`shared/src/complaintGenerator.ts`) produces factual, neutral drafts using only verified report evidence.
- Full UI workflow implemented:
  - `/complaint` (ComplaintPage): review, edit, reset, and copy complaint draft.
  - `/handoff` (HandoffPage): verified official channel opening (portal, mailto, phone) with explicit disclaimer that RoadSense never automatically submits complaints.
  - `/reference` (ReferencePage): optional recording of official civic tracking ID with skip capability.
  - `/history` (HistoryPage): enhanced with complaint details, reference ID badge, and citizen submission status.
- State transitions strictly enforced:
  `complaint_ready` → `review` → `handoff_opened` → `submitted_by_user` → `reference_recorded`.
- `handoff_opened` ≠ `submitted_by_user`: Opening an external channel only marks `handoff_opened`; only explicit citizen confirmation ("Yes, I submitted it") transitions to `submitted_by_user`.
- No fake government reference IDs, automated logins, CAPTCHA bypasses, or portal scrapers.
