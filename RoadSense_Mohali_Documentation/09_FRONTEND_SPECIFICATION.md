# Frontend Specification

## Stack

- React
- Vite
- TypeScript
- Tailwind CSS
- React Router
- TanStack Query or simple fetch abstraction
- Leaflet only if map is needed in MVP

---

# Folder structure

```text
client/src/
  app/
  components/
    common/
    capture/
    analysis/
    routing/
    complaint/
    history/
  pages/
    HomePage.tsx
    CapturePage.tsx
    AnalysisPage.tsx
    RoutingPage.tsx
    ComplaintPage.tsx
    HandoffPage.tsx
    ReferencePage.tsx
    HistoryPage.tsx
    SourcesPage.tsx
  hooks/
  services/
  types/
  utils/
```

---

# Design rules

1. Mobile-first.
2. One primary action per screen.
3. No dark patterns.
4. No fake progress.
5. Show source information for government routes.
6. Always let user go back.
7. Never lose report state after an ordinary network failure.

---

# Component requirements

### `ImageCapture`
Props:
- onSelect
- maxSize
- acceptedTypes

### `AnalysisCard`
Shows:
- assessment;
- damage;
- severity;
- description;
- reason.

### `RoutingCard`
Shows:
- authority;
- route;
- source;
- limitation.

### `ComplaintEditor`
Shows editable subject/body.

### `StatusBadge`
Maps status to:
- text;
- icon;
- accessible label.

---

# Client-side state

Use a report state machine rather than a collection of unrelated booleans.

Bad:
`isLoading`, `isDone`, `isError`, `isSubmitted`, `isDuplicate`

Better:
`status = "analysing"`

---

# Prevent double submission

Disable action while request is in flight.

Use request IDs.

---

# Browser permissions

Camera:
- ask only when needed.

Location:
- ask only before location-dependent step.

If denied:
- explain why;
- offer manual/unrouted path.
