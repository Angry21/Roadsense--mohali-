# Deployment Runbook

## 1. Local prerequisites

- Node.js LTS
- npm
- Git
- MongoDB local or hosted
- configured AI API key
- modern Chromium browser

Optional:
- Docker
- Capacitor / Android Studio

---

# 2. Setup

```bash
git clone <your-repository>
cd roadsense

cp .env.example .env

npm install
npm run dev
```

If monorepo:
```bash
cd server
npm install

cd ../client
npm install
```

---

# 3. Environment

Never commit:
`.env`

Commit:
`.env.example`

---

# 4. Build

```bash
npm run build
npm test
npm run lint
```

---

# 5. Pre-deployment

Run:
- typecheck;
- unit tests;
- integration tests;
- E2E;
- security checks;
- source registry verification.

---

# 6. Production architecture

For college deployment, simple hosting is enough:

Frontend:
- Vercel/Netlify/static host.

Backend:
- Render/Railway/Fly.io/AWS/etc.

Database:
- MongoDB Atlas.

AI:
- server-side provider.

Do not expose database or AI credentials to frontend.

---

# 7. Health endpoint

`GET /api/health`

Response:

```json
{
  "ok": true,
  "service": "roadsense-api",
  "version": "1.0.0"
}
```

Do not include secrets.

---

# 8. Observability

Track:
- request count;
- error count;
- latency;
- AI failure count.

Do not log raw photos or unnecessary personal data.
