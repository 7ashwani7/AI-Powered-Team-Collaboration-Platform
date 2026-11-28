# Deployment & Operations Guide

## 1. Mandatory Production Environment Variables

The backend validates environment configuration strictly at startup (`backend/src/config/env.js`) and refuses to boot in `NODE_ENV=production` unless all mandatory security variables are set:

| Variable | Description | Production Requirement |
| :--- | :--- | :--- |
| `NODE_ENV` | Runtime mode | Set to `production` |
| `PORT` | HTTP & Socket.IO port | Default `5000` |
| `CLIENT_ORIGIN` | Allowed frontend origin(s), comma-separated | Exact HTTPS domain(s), never `*` |
| `MONGODB_URI` | MongoDB connection string | Production URI / Atlas SRV string |
| `JWT_ACCESS_SECRET` | HMAC secret for access JWTs | Random 32+ char cryptographically strong secret |
| `JWT_REFRESH_SECRET` | HMAC secret for refresh tokens | Distinct random 32+ char secret |
| `INTEGRATION_ENCRYPTION_KEY` | AES-256-GCM key for OAuth tokens & webhook secrets | Exact 64-character hex string (32 bytes) |

### Optional AI & Integration Settings

| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `AI_PROVIDER` | `disabled` | `disabled`, `openai`, `gemini`, or `anthropic` |
| `AI_API_KEY` | empty | Server-only API key (never exposed to browser) |
| `AI_MODEL` | empty | Optional override (defaults: `gpt-4o-mini`, `gemini-2.0-flash`, `claude-3-5-haiku-latest`) |
| `AI_MAX_TOKENS_PER_REQUEST` | `1500` | Per-request completion token cap |
| `AI_DAILY_WORKSPACE_TOKEN_LIMIT` | `250000` | Workspace daily AI token quota |
| `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` | empty | GitHub OAuth app credentials |
| `GITHUB_CALLBACK_URL` | `.../api/v1/integrations/github/callback` | Public HTTPS callback URL |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM` | empty | Outbound email transport (falls back to JSON logger when unconfigured) |
| `UPLOAD_MAX_SIZE_MB` / `UPLOAD_DIR` | `10` / `./uploads` | Persistent volume path for task attachments |

Generate strong secrets with Node.js:
```bash
node -e "console.log('JWT:', require('crypto').randomBytes(48).toString('base64url')); console.log('ENC:', require('crypto').randomBytes(32).toString('hex'));"
```

---

## 2. Docker Compose Production Deployment

1. Provide required environment secrets in `.env` at repository root (or shell environment):
   - `JWT_ACCESS_SECRET`
   - `JWT_REFRESH_SECRET`
   - `INTEGRATION_ENCRYPTION_KEY`
   - Optional: `CLIENT_ORIGIN`, `AI_PROVIDER`, `AI_API_KEY`
2. Build and launch MongoDB, Backend (`node backend/src/server.js`), and Frontend Nginx (`frontend/dist` + `/api` & `/socket.io` proxy):
   ```bash
   docker compose up -d --build
   ```
3. Verify live readiness endpoints:
   - `GET http://localhost:8080/api/v1/health` -> `200 OK`
   - `GET http://localhost:8080/api/v1/ready` -> checks active MongoDB connection

---

## 3. Standalone Manual Deployment Checklist

1. Build frontend static assets (`npm run build`), producing optimized code-split chunks in `frontend/dist/`.
2. Install production backend dependencies (`npm ci --workspace=backend --omit=dev`).
3. Ensure reverse proxy (Nginx / ALB / Cloudflare) forwards HTTP requests to port `5000` and enables WebSocket `Upgrade` + `Connection` headers on `/socket.io/`.
4. Back `/app/backend/uploads` with durable persistent storage or mount a network volume.
5. Configure automated daily MongoDB backups and log aggregation on structured JSON stdout logs.
