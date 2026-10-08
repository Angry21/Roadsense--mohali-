# Requirement Traceability Matrix

| Requirement | Implementation area | Test |
|---|---|---|
| Capture image | ImageCapture | CAP-001 |
| Full-frame | ImageService | AI-009 |
| GPS | LocationService | GPS-001 |
| AI analysis | AIProvider | AI-001..008 |
| Mohali route | RoutingService | RT-001..006 |
| Duplicate | DuplicateService | DUP-001..005 |
| Complaint | ComplaintService | CMP-001..005 |
| User review | ComplaintEditor | UI-010 |
| Official handoff | HandoffPage | SUB-001..003 |
| Reference ID | ReferencePage | SUB-004 |
| History | ReportService | HIST-001 |
| Security | middleware | SEC-001..008 |
| Source provenance | registry | SRC-001..005 |

---

# Release gate

Every checked requirement must have:
- code;
- test;
- documentation;
- demo evidence where applicable.
