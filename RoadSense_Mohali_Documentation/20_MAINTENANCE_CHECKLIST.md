# Maintenance Checklist

## Before every release

### Government sources
- [ ] Open MC Mohali official page.
- [ ] Open Citizen Charter.
- [ ] Open Punjab Local Government grievance page.
- [ ] Verify every URL.
- [ ] Verify phone numbers.
- [ ] Verify portal links.
- [ ] Update `verifiedAt`.
- [ ] Update registry version.

### AI
- [ ] Confirm configured model.
- [ ] Confirm schema unchanged.
- [ ] Run AI regression set.
- [ ] Review false positives.
- [ ] Review false negatives.

### Security
- [ ] Rotate compromised keys immediately.
- [ ] Run dependency audit.
- [ ] Check frontend bundle for secrets.
- [ ] Check logs for sensitive data.

### Tests
- [ ] Unit.
- [ ] Integration.
- [ ] E2E.
- [ ] Accessibility.
- [ ] Production smoke test.

---

# Source-change policy

If an official website changes:
1. do not guess replacement values;
2. find the new official source;
3. update registry;
4. add source note;
5. rerun routing tests;
6. release only after verification.

---

# AI model-change policy

Changing model requires:
- new model value in config;
- evaluation run;
- output schema check;
- regression comparison;
- documentation update.

Do not change the model merely because a newer model exists.
