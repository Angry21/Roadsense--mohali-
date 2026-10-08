# Research & Academic Framing

## 1. Correct positioning

RoadSense should be presented as:

> A Mohali-specific implementation of an AI-assisted civic road-damage reporting workflow, developed for the college project and informed by existing civic-reporting systems and open-source related work.

Do not write:
> “We invented AI pothole reporting.”

---

# 2. Related work

A directly relevant open-source project is:

**Pothole Reporter – coding-parrot**

Repository:
https://github.com/coding-parrot/pothole-reporter

Its public documentation describes a workflow involving:
- road image capture;
- AI-based road-damage analysis;
- location association;
- source-backed routing;
- complaint drafting;
- user-controlled email submission;
- duplicate handling and local/shared history in its broader implementation.

RoadSense simplifies this into a Mohali-only college MVP.

---

# 3. What is original in RoadSense

The student implementation can legitimately claim originality in:
- Mohali-specific scope;
- local source registry;
- simplified architecture;
- UI/UX;
- integration of AI analysis + local routing + complaint preparation;
- database/report lifecycle;
- evaluation dataset created for the project;
- implementation decisions and tests.

---

# 4. Limitations

Explicitly state:
- AI may misclassify images.
- GPS may be inaccurate.
- government routing information can change.
- exact road ownership is not always known.
- official submission remains a user action.
- MVP is not a government service.
- current implementation is limited to Mohali.

---

# 5. Suggested viva answer

### “Is this copied from GitHub?”

Answer:

> “We studied the open-source Pothole Reporter project as related work and used its high-level workflow as inspiration. We did not reproduce its entire production architecture. Our implementation is a simplified Mohali-specific system with our own data model, routing registry, UI, API structure, validation, testing and complaint workflow. We also acknowledge the upstream project in our documentation.”

---

# 6. Suggested abstract

```text
RoadSense is an AI-assisted civic reporting system designed for road
damage complaints in Mohali. The system allows a user to capture a road
image and provide its location. A vision model analyses the complete image
to determine whether visible road-surface damage is present and classifies
the issue by type and severity. The application then uses a source-backed
Mohali routing registry to suggest an appropriate official grievance
channel. It prepares an editable complaint containing the observed issue,
location and photographic evidence. The user remains responsible for
reviewing and submitting the complaint through the official channel and
can record the resulting reference number in the application. The design
prioritizes provenance, uncertainty handling and fail-closed routing rather
than pretending to automate government systems that are not publicly
available for integration.
```
