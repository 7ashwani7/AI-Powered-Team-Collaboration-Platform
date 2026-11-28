# AI-Powered Team Collaboration Platform (UnifiedOps)

An enterprise-grade multi-tenant project management and team collaboration platform architected for ~500 teams within one unified workspace. Built with React (pure JavaScript/JSX), Tailwind CSS (complete Light & Dark themes), Node.js, Express, MongoDB, Socket.IO, configurable backend AI providers with human approval workflows, and live Recharts analytics.

---

## Core Modules & Capabilities

- **Authentication & Security (`Phase 06`, `Phase 17`):** Registration, email verification, single-flight `httpOnly` cookie refresh token rotation, active session revocation manager, forgot/reset password, Helmet CSP/frameguard headers, NoSQL operator sanitization, and role-based access control (`owner`, `admin`, `member`, `guest`).
- **Workspace & ~500-Team Management (`Phase 07`):** Multi-tenant workspace creation, workspace switching (`X-Workspace-Id`), token-hashed email invitations, paginated search across 500+ teams, team-level roles (`team_lead`, `team_member`, `team_observer`), and audit logging.
- **Projects & Tasks (`Phase 09`–`Phase 10`):** Project CRUD, multi-team assignments, visibility ACLs (`workspace`, `team`, `private`), computed completion progress, sequential task keys (`KEY-1`), Kanban Board, List View, Calendar View, subtasks, cycle-checked dependencies, comments with mentions, and validated file attachments.
- **Meetings & Documents (`Phase 11`–`Phase 12`):** Meeting scheduling, agendas, participant RSVPs, notes/transcripts, one-click action-item conversion, hierarchical non-cyclic folders, granular document ACL sharing, immutable version history with restore, and permission-filtered full-text search.
- **GitHub Integration (`Phase 13`):** AES-256-GCM encrypted OAuth token storage, repository linking & sync (commits, pull requests, branches), HMAC SHA-256 webhook signature verification with delivery deduplication, and `[KEY-123]` task key auto-linking.
- **Real-Time Notifications (`Phase 14`):** JWT-authenticated Socket.IO rooms (`user:*`, `workspace:*`, `project:*`), real-time task/mention/project/meeting alerts, deduplicated upcoming deadline & meeting reminder scans, and granular per-category user notification preferences.
- **AI Intelligence System (`Phase 15`):** Modular backend AI layer (`openai`, `gemini`, `anthropic`, or `disabled` with deterministic data-backed fallback), strict prompt-injection delimiters & entity allowlists, daily workspace token quotas, and all 7 capabilities: Workspace Assistant, Project Health Analysis, Blocker Detection, Risk Detection, Meeting Intelligence, Document Intelligence, and Human-Confirmed Recommendation Execution with immutable audit trails.
- **Real-Data Analytics & Reporting (`Phase 16`):** Live MongoDB delivery metrics, daily completion trends, deadline punctuality, contributor & team workload charts (`Recharts`), date/project/team filters, and formula-safe CSV / JSON report exports.

---

## Architecture & Tech Stack

- **Frontend (`frontend/`):** React 18, Vite 6, JavaScript/JSX (zero TypeScript), Tailwind CSS 3, React Router, Lucide React icons, Socket.IO Client, Recharts.
- **Backend (`backend/`):** Node.js, Express, MongoDB + Mongoose, JWT + bcryptjs, Zod validation, Multer, Nodemailer, Socket.IO, Helmet, express-rate-limit.
- **Documentation (`docs/`):**
  - [Project Overview](docs/PROJECT-OVERVIEW.md) | [Requirements](docs/REQUIREMENTS.md) | [Features](docs/FEATURES.md) | [User Roles](docs/USER-ROLES.md)
  - [System Architecture](docs/ARCHITECTURE.md) | [Tech Stack](docs/TECH-STACK.md) | [System Diagrams](docs/SYSTEM-DIAGRAM.md)
  - [Database Schema](docs/DATABASE-SCHEMA.md) | [UI/UX Guidelines](docs/UI-UX-GUIDELINES.md)
  - [API Documentation](docs/API-DOCUMENTATION.md) | [Deployment Guide](docs/DEPLOYMENT.md) | [Final Audit](docs/FINAL-AUDIT.md)
  - [Development Progress Tracker](docs/DEVELOPMENT-STATUS.md)

---

## Local Development

### Prerequisites

- Node.js 20+
- npm 10+
- MongoDB 7+ (local instance or connection URI)

### Setup

1. Install dependencies from repository root:
   ```bash
   npm install
   ```
2. Configure environment files:
   - Copy `backend/.env.example` to `backend/.env` and set `MONGODB_URI`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `INTEGRATION_ENCRYPTION_KEY`, and optional `AI_*` / `GITHUB_*` / `SMTP_*` variables.
   - Copy `frontend/.env.example` to `frontend/.env`.
3. Run development servers in separate terminals:
   ```bash
   npm run dev:backend
   npm run dev:frontend
   ```

### Verification Commands

```bash
npm run lint    # ESLint across backend & frontend
npm run build   # Production Vite bundle in frontend/dist
npm run test    # Full Vitest integration & UI test suites
```

---

## Containerized Production Deployment

See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for full production instructions and `docker-compose.yml` orchestration.
