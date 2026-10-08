# User Flows and UX State Machine

## 1. Home

Actions:
- `Report road damage`
- `My reports`
- `How it works`
- `Sources & limitations`

Hero message:
> Photograph a road problem. RoadSense prepares the complaint.

Do not claim:
> “We automatically report it to the government.”

---

# 2. Capture screen

Elements:
- camera/upload selector;
- preview;
- retake;
- continue;
- permission explanation.

Validation:
- no file;
- unsupported type;
- oversized image;
- image decode failure.

---

# 3. Location screen

Show:
- permission status;
- coordinates;
- accuracy;
- map preview;
- `Use this location`;
- `Retry`;
- `Continue without location`.

If accuracy is poor:
- warn;
- allow retry;
- do not silently use stale coordinates.

---

# 4. Analysis screen

Stages:
1. Uploading image
2. Analysing road condition
3. Validating AI result
4. Preparing assessment

Never display an invented progress percentage.

---

# 5. Analysis result

Display:
- Detected / Not detected / Needs review
- damage type
- severity
- description
- reason
- image

Buttons:
- `Accept assessment`
- `Edit`
- `Retake photo`

If AI says `undamaged`, do not force a complaint.

---

# 6. Routing screen

Show:
- location;
- supported area status;
- selected official route;
- why route was selected;
- source and verification date;
- fallback channel.

Important:
> “Suggested route” is safer wording than “Correct authority” unless the dataset proves exact responsibility.

---

# 7. Duplicate screen

If probable duplicate:
- show nearby report date;
- approximate distance;
- issue type;
- user chooses:
  - `View existing`
  - `Report anyway`

Do not reveal private reporter information.

---

# 8. Complaint editor

Sections:
- Subject
- Complaint body
- Location
- Damage details
- Evidence image
- Official channel

Buttons:
- `Save draft`
- `Open official channel`

The draft is editable.

---

# 9. Official handoff

Important Invariant:
`handoff_opened` ≠ `submitted_by_user`
Opening a portal or email client only records `handoff_opened`. The application NEVER assumes or records external submission without explicit confirmation by the citizen.

For email:
- explain that the email composer is opening;
- say the user must press Send;
- after returning, ask:
  - `Did you submit it?`
  - Yes / No

For portal:
- open official portal in new window;
- form filling helper with one-click copy buttons;
- prominent citizen disclaimer: RoadSense never submits complaints automatically;
- citizen confirms submission:
  - `Yes, I submitted it` → transitions to `submitted_by_user`, navigates to `/reference`
  - `Submit later / Save draft` → retains `handoff_opened`, navigates to `/history`

---

# 10. Reference screen

Fields:
- official reference ID;
- submitted date;
- optional note.

After save:
`submitted_by_user` → `reference_recorded`

---

# 11. History

Cards show:
- thumbnail;
- issue;
- severity;
- date;
- location;
- status;
- reference ID.

No fake live status.

---

# 12. Accessibility

Every:
- button has accessible label;
- form field has label;
- error has visible text;
- icon-only control has tooltip/aria-label;
- focus is visible.

Avoid colour-only status communication.
