# Backend Specification

## Stack

- Node.js
- Express
- TypeScript
- Mongoose
- Zod or equivalent schema validation

---

# Middleware order

1. request ID
2. security headers
3. CORS
4. body/file size limits
5. request logging
6. route handler
7. error handler

---

# File upload rules

Suggested initial limits:
- max 10 MB;
- JPEG/PNG/WebP;
- reject executable/mismatched MIME content;
- decode image server-side before AI.

Do not trust filename extension.

---

# AI provider adapter

```ts
interface AIProvider {
  analyzeRoadImage(input: {
    imageBuffer: Buffer;
    mimeType: string;
  }): Promise<RoadAnalysis>;
}
```

This allows:
- OpenAI implementation;
- mock provider for tests;
- future local model.

---

# Routing adapter

```ts
interface RoutingProvider {
  resolve(latitude: number, longitude: number): Promise<RouteResult>;
}
```

---

# Complaint service

```ts
interface ComplaintService {
  generate(input: ComplaintInput): ComplaintDraft;
}
```

Prefer deterministic templates over LLM-generated complaint prose.

---

# Logging

Log:
- request ID;
- endpoint;
- duration;
- status code;
- error code.

Do not log:
- API keys;
- full image;
- full complaint if it contains personal information;
- raw location unless needed for debugging and protected.

---

# Environment variables

```env
NODE_ENV=development
PORT=4000
MONGODB_URI=
AI_PROVIDER=
AI_API_KEY=
AI_MODEL=
CLIENT_ORIGIN=
MAX_IMAGE_BYTES=10485760
ROUTING_REGISTRY_VERSION=
```

`.env` must never be committed.
