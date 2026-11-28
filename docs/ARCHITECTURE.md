# System Architecture Specification

**Document Version:** 1.0  
**Phase:** 02 — System Architecture  
**Dependencies:** Phase 01 (`PROJECT-OVERVIEW.md`, `REQUIREMENTS.md`, `FEATURES.md`, `USER-ROLES.md`)  

---

## 1. Architectural Overview & Design Philosophy

The **AI-Powered Team Collaboration Platform** uses a **Modular Monolith** backend paired with a **Single-Page Application (SPA)** frontend inside a monorepo (`frontend/`, `backend/`, `docs/`, `tests/`).

### Why a Modular Monolith for v1.0?
1. **Cross-Module Transactional & Domain Cohesion:** Core platform behaviors span modules directly—converting a Meeting action item into a Task, computing Project Health from Tasks and GitHub Pull Requests, and enforcing unified Document/Project ACLs inside AI context retrieval. A modular monolith enforces crisp internal domain service interfaces without distributed transaction overhead or network hop latency.
2. **Multi-Tenant Scalability (~500 Teams per Workspace):** Logical tenant and team partitioning (`workspaceId` + `teamId` compound indexes, scoped Socket.IO rooms, paginated server queries, and bounded AI retrieval) handles ~500 active teams inside one workspace cleanly on a single horizontally scalable Node/Express tier and MongoDB cluster.
3. **Clear Extraction Seams:** Every module lives under distinct controller, validator, service, and model boundaries; heavy workers (GitHub backfill, scheduled deadline checks, AI batch health analysis) can be moved to dedicated worker processes sharing the same service modules without rewriting domain logic.

---

## 2. Monorepo & Component Topology

```text
AI-Powered-Team-Collaboration-Platform/
├── frontend/                 # React + Vite + Tailwind CSS (Pure JS / JSX)
│   └── src/
│       ├── assets/           # Static non-decorative assets (logos, SVG brand marks)
│       ├── components/       # Reusable UI primitives (Button, Modal, Table, Card, EmptyState)
│       ├── layouts/          # AuthLayout, AppShellLayout (Sidebar, Header, AI Drawer)
│       ├── pages/            # Route-level page entry points
│       ├── modules/          # Feature-scoped UI modules (auth, workspace, teams, projects, tasks, meetings, docs, github, notifications, analytics, ai)
│       ├── hooks/            # Shared React hooks (useDebounce, usePagination, useTheme, useWorkspace)
│       ├── contexts/         # AuthContext, WorkspaceContext, ThemeContext, SocketContext, NotificationContext
│       ├── services/         # apiClient + domain API wrappers
│       ├── utils/            # Formatters, permission helpers, date/validation utilities
│       ├── routes/           # PublicRoutes, ProtectedRoutes, role guards
│       ├── styles/           # Tailwind entry + Light/Dark CSS variable tokens
│       └── main.jsx          # Application bootstrap
├── backend/                  # Node.js + Express + Mongoose + Socket.IO (Pure JS)
│   └── src/
│       ├── config/           # Env validation, DB connection, CORS, logger, AI config
│       ├── controllers/      # HTTP boundary handlers (parse input -> invoke service -> respond)
│       ├── middleware/       # Auth JWT, Workspace context, RBAC, rate limits, upload, error handling
│       ├── models/           # Mongoose schemas + compound indexes
│       ├── routes/           # Versioned REST route modules (/api/v1/*)
│       ├── services/         # Core domain business logic & cross-module orchestration
│       ├── integrations/     # GitHub OAuth/Sync/Webhook adapter, Email service, File storage driver
│       ├── ai/               # Modular LLM providers, context retriever, prompt manager, guardrails, approval workflow
│       ├── sockets/          # Socket.IO auth, workspace/project room registry, event emitters
│       ├── validators/       # Zod request validation schemas
│       ├── utils/            # AppError classes, crypto helpers, pagination helper, token utilities
│       ├── app.js            # Express app composition (testable without listening port)
│       └── server.js         # Process entry point (HTTP server + DB + Socket.IO + graceful shutdown)
├── docs/                     # Phase-by-phase architecture, schema, design, status, and audit documentation
└── tests/                    # Cross-layer integration & end-to-end tests (plus module unit tests)
```

---

## 3. Frontend Architecture (React + Vite + JavaScript/JSX)

### 3.1 Strict Language & Build Strategy
- **100% JavaScript & JSX (`.js`, `.jsx`)**: Zero TypeScript or `.tsx` files anywhere in the repository.
- **Vite Code Splitting**: All feature pages (Kanban board, Calendar, Document Editor, Analytics charts, GitHub Activity, AI Assistant) load lazily via `React.lazy` and `Suspense` wrapped in an ErrorBoundary + accessible loading skeleton fallback.

### 3.2 Layered Client Architecture
1. **Transport Layer (`services/apiClient.js`)**:
   - Thin wrapper over `fetch` (or `axios`) configured with `baseURL` from `VITE_API_BASE_URL`.
   - Automatically attaches `Authorization: Bearer <accessToken>` and `X-Workspace-Id: <activeWorkspaceId>`.
   - Implements **single-flight silent token refresh**: if parallel API calls hit `401 TOKEN_EXPIRED`, one refresh call executes via `httpOnly` cookie/refresh endpoint while queued requests await the renewed access token; failure triggers clean logout and redirect to `/login`.
   - Supports `AbortController` cancellation on filter changes and component unmounts.
2. **Domain Service Modules (`services/*.service.js`)**:
   - Stateless functions mapping cleanly to backend `/api/v1/*` resources (`authService`, `workspaceService`, `teamService`, `projectService`, `taskService`, `meetingService`, `documentService`, `githubService`, `notificationService`, `analyticsService`, `aiService`).
3. **Global Context Layer (`contexts/`)**:
   - `ThemeContext`: Detects OS `prefers-color-scheme` on first load, toggles `.dark` class on `<html>`, persists choice in `localStorage` (`theme_preference`), guarantees seamless theme switching across all modules and charts.
   - `AuthContext`: Holds `user`, `isAuthenticated`, `isBootstrapping`, and actions (`login`, `register`, `logout`, `refreshSession`).
   - `WorkspaceContext`: Holds authorized workspaces list, `activeWorkspace`, `workspaceRole`, `teamMemberships`, `switchWorkspace(workspaceId)`, and declarative permission checks (`can('manage_workspace')`, `canEditProject(project)`).
   - `SocketContext`: Connects Socket.IO only when `isAuthenticated && activeWorkspace?._id`, rejoins rooms cleanly upon workspace switching, and dispatches normalized real-time events to subscriber hooks.
   - `NotificationContext`: Maintains real-time unread counter and synced notification drawer state.
4. **Module & UI Layer (`modules/`, `components/`, `layouts/`)**:
   - **Shared Design Primitives (`components/ui/`)**: Rectangular `Button`, `Input`, `Select`, `Textarea`, `Modal`, `Drawer`, `DataTable`, `Badge`, `Tabs`, `Skeleton`, `EmptyState`, `ErrorBanner`, `ConfirmDialog`.
   - **No Fake State**: Lists and dashboards read directly from API responses; zero hardcoded arrays or placeholder statistics.

### 3.3 Routing & Guard Pipeline (`routes/`)
- `PublicOnlyRoute`: Redirects authenticated users to `/dashboard` (e.g., `/login`, `/register`, `/forgot-password`, `/reset-password`).
- `PublicLegalRoute`: Always accessible (`/privacy-policy`, `/terms`, `/verify-email`).
- `ProtectedRoute`: Requires verified session (or routes unverified accounts to `/verify-email-notice` for restricted actions).
- `WorkspaceGuard`: Ensures user has at least one workspace (otherwise routes to `/onboarding/create-workspace`) and scopes all app routes under `AppShellLayout`.

---

## 4. Backend Architecture (Node.js + Express + Mongoose)

### 4.1 Express Middleware & Request Pipeline
Every inbound HTTP request passes through an ordered, deterministic middleware pipeline:

1. **Request Context & Telemetry**: Assigns `req.requestId` (UUID) and structured request logger (`pino` / custom JSON logger redacting `authorization`, `password`, `token`, `secret` fields).
2. **Security Hardening**: `helmet` (CSP/HSTS/XSS/Frame protections), strict `cors` whitelist (`CLIENT_ORIGIN` env), `compression`.
3. **Raw Body Capture for Webhooks**: Mounts raw buffer capture exclusively on `/api/v1/integrations/github/webhooks` **before** `express.json()` so HMAC SHA-256 verification computes over exact GitHub payload bytes.
4. **Body Parsing & Sanitization**: `express.json({ limit: '1mb' })`, `cookieParser()`, and NoSQL operator sanitizer (recursively strips keys starting with `$` or containing `.` from `req.body`, `req.query`, `req.params`).
5. **Rate Limiting**:
   - Baseline API limiter (e.g., `300 req / 15 min / IP`).
   - Strict Auth limiter (`15 req / 15 min / IP` on login/register/forgot-password).
   - AI endpoint limiter (per-user & per-workspace token/request quota enforcement).
6. **Authentication (`authenticateJWT`)**: Validates Bearer JWT, verifies `user.status === 'active'`, validates `Session` revocation / `tokenVersion`, sets `req.user`.
7. **Email Verification Guard (`requireVerifiedEmail`)**: Enforced on workspace creation, invites, integrations, and AI endpoints.
8. **Tenant Isolation (`requireWorkspaceContext`)**: Reads `X-Workspace-Id` (or route `:workspaceId`), verifies active `WorkspaceMember` record in MongoDB, attaches `req.workspace` and `req.workspaceMember` (including `role`).
9. **Input Validation (`validateRequest(zodSchema)`)**: Rejects malformed payloads with `422 Unprocessable Entity` before reaching controllers.
10. **Controller → Service → Model Execution**:
    - Controllers stay thin: extract validated input + context, invoke service, return standardized JSON response.
    - Services enforce team/project/document ACL rules, execute business logic, write `ActivityLogs` / `AuditLogs`, enqueue `Notifications`, and emit `Socket.IO` events.
11. **Centralized Error Handler**: Catches `AppError` subclasses (`ValidationError`, `UnauthorizedError`, `ForbiddenError`, `NotFoundError`, `ConflictError`, `ExternalServiceError`) and unexpected errors, emitting sanitized JSON with `requestId`.

### 4.2 Domain Service Modules
Each platform capability is encapsulated in a dedicated backend service module:
- `authService` & `sessionService`
- `workspaceService` & `invitationService`
- `teamService` (optimized for ~500 teams with cursor/page queries)
- `projectService` (auto-progress calculation + activity timeline)
- `taskService` (Kanban/List/Calendar queries, subtasks, cycle-checked dependency DAG validation, attachments, comments)
- `meetingService` (schedules, agendas, RSVPs, notes, action item → task conversion)
- `documentService` (hierarchical folders, recursive or path-materialized folder validation, granular ACL evaluator, immutable version snapshots, ACL-filtered text search)
- `githubIntegrationService` (OAuth lifecycle, encrypted token management, repo sync, webhook ingestion, task key auto-linking)
- `notificationService` (persistence, preference checks, Socket.IO dispatch)
- `analyticsService` (indexed MongoDB aggregation pipelines only)
- `auditService` & `activityService` (dual logging: operational user timeline vs. security/AI immutable audit trail)

---

## 5. API Communication & Real-Time Protocol

### 5.1 REST Contract (`/api/v1`)

| Aspect | Standard Specification |
| :--- | :--- |
| **Base Prefix** | `/api/v1` (plus `/health` liveness & `/ready` DB readiness probe) |
| **Success Response** | `{ "success": true, "data": { ... }, "meta": { "page": 1, "limit": 25, "total": 500, "totalPages": 20 } }` |
| **Error Response** | `{ "success": false, "error": { "code": "FORBIDDEN_RESOURCE", "message": "...", "details": [...], "requestId": "..." } }` |
| **Tenant Header** | `X-Workspace-Id: <24-char ObjectId>` required on all workspace-scoped routes |
| **Idempotency / Concurrency** | Conditional version fields or safe atomic `$set` / `$addToSet` updates; webhook deduplication via `X-GitHub-Delivery` |
| **Pagination** | Default `limit=25`, hard cap `limit=100`; supports `search`, `sortBy`, `sortOrder` |

### 5.2 Endpoint Domain Map
- `/api/v1/auth/*` — Register, verify email, login, refresh, logout, forgot/reset password, active sessions
- `/api/v1/workspaces/*` — CRUD, settings, switch metadata, members, roles, invitations
- `/api/v1/teams/*` — Paginated team CRUD (~500 teams), member assignment, team roles, overview & activity
- `/api/v1/dashboard/*` — Aggregated real-data workspace overview (`myTasks`, `recentProjects`, `deadlines`, `activity`, `healthSummary`)
- `/api/v1/projects/*` — Project CRUD, archive/restore, team assignment, timeline
- `/api/v1/tasks/*` — Task CRUD, board/list/calendar views, subtasks, dependencies, comments, attachments
- `/api/v1/meetings/*` — Meeting CRUD, agenda, RSVP, notes, action item conversion
- `/api/v1/folders/*` & `/api/v1/documents/*` — Folder hierarchy, doc CRUD, sharing/ACLs, versions/restore, authorized search
- `/api/v1/integrations/github/*` — OAuth connect/callback, disconnect/status, repo list/link, sync trigger, commits/PRs/branches, webhooks
- `/api/v1/notifications/*` — List history, unread count, mark read/all read, preferences
- `/api/v1/analytics/*` — Project health/progress, task completion, team workload, deadline performance, trends, export
- `/api/v1/ai/*` — Assistant query, project health analysis, blocker scan, risk scan, meeting intelligence, document intelligence, recommendations list & approve/reject workflow
- `/api/v1/audit-logs/*` — Owner/Admin read-only security & AI action audit trail

### 5.3 Real-Time Socket.IO Architecture
- **Connection Auth**: Client sends JWT via `socket.handshake.auth.token`. Server verifies JWT and attaches `socket.data.userId`. Unauthenticated handshakes are rejected immediately.
- **Room Partitioning**:
  - Automatic personal room: `user:{userId}`
  - On `workspace:subscribe(workspaceId)`: Server verifies `WorkspaceMembers` membership in DB before joining `workspace:{workspaceId}` (leaving prior workspace room on workspace switch).
  - On `project:subscribe(projectId)`: Server verifies project read visibility (workspace/team/private ACL) before joining `project:{projectId}`.
- **Server-Only Mutations & Broadcasts**: Clients never mutate database state over WebSockets; all mutations execute via validated REST endpoints, which then emit targeted room notifications:
  - `notification:new` → `user:{targetUserId}`
  - `task:created` / `task:updated` / `task:deleted` → `project:{projectId}`
  - `comment:created` → `project:{projectId}`
  - `project:updated` → `workspace:{workspaceId}` (or authorized `project:{projectId}` for private projects)
  - `meeting:updated` → `user:{participantId}` / `project:{projectId}`
  - `github:activity` → `project:{projectId}`
  - `ai:recommendation_created` / `ai:recommendation_resolved` → `project:{projectId}` & `user:{targetUserId}`

---

## 6. AI Intelligence Service Architecture

The AI layer (`backend/src/ai/`) operates exclusively on the backend and treats LLMs as untrusted reasoning engines bounded by strict authorization, deterministic retrieval, schema validation, and human approval.

### 6.1 Modular Components
1. **Provider Abstraction Layer (`ai/providers/`)**:
   - Unified `LLMProvider` contract: `complete({ systemPrompt, userPrompt, responseFormat, maxTokens, temperature, timeoutMs })`.
   - Configurable via environment variables (`AI_PROVIDER=openai|gemini|anthropic|none`, `AI_MODEL`, `AI_API_KEY`, `AI_TIMEOUT_MS`).
   - Built-in retry (max 2 retries on transient 429/503) and circuit-breaker/fallback behavior.
2. **Permission-Aware Context Retriever (`ai/contextRetriever.js`)**:
   - Never gives an LLM raw database access.
   - Builds an authorization scope for `req.user` (`workspaceId`, `workspaceRole`, `userTeamIds`, `accessibleProjectIds`, `accessibleDocumentIds`).
   - Queries only authorized MongoDB slices bounded by strict item/character budgets (e.g., top 20 relevant tasks, latest 15 activity entries, top 5 authorized document excerpts matching query terms).
3. **Prompt Manager & Injection Defense (`ai/promptManager.js` + `ai/guardrails.js`)**:
   - Encloses all workspace records, meeting transcripts, and document text inside explicit boundary tags (`<workspace_context>...</workspace_context>`) accompanied by system instructions declaring all context data as non-executable untrusted text.
   - Strips control sequences and bounds prompt lengths before calling providers.
   - Validates structured JSON outputs with Zod schemas and verifies every cited ID (`taskId`, `projectId`, `docId`, `userId`) actually belongs to the authorized retrieved context set—dropping hallucinated or unauthorized references.
4. **Seven Dedicated AI Capabilities**:
   - **Workspace Assistant**: Answers natural-language workspace questions with cited source links.
   - **Project Health Analysis**: Combines deterministic metrics (completion %, overdue ratio, blocked count, stagnation days) with LLM narrative explanation; persists result in `AIInsights`.
   - **Blocker Detection**: Traverses dependency graphs (`blockedBy`), repeated due-date changes, and stale GitHub PRs to surface prioritized blockers.
   - **Risk Detection**: Evaluates upcoming 7/14-day deadline clusters, member active-task overload thresholds, and dormant projects.
   - **Meeting Intelligence**: Summarizes `MeetingNotes` / transcripts and proposes structured `actionItems` (owner, due date, rationale).
   - **Document Intelligence**: Summarizes authorized documents, extracts key decisions/specs, and answers Q&A grounded strictly in documents the requester can view.
   - **Recommendations & Approval Workflow**:
     - Consequential mutations (creating tasks from meeting action items, changing task priority/due dates, reassigning overloaded work, flagging project status) are written as `AIRecommendations` (`status: 'pending'`).
     - Zero automatic execution. Clicking **Approve** triggers `recommendationService.approve(id, req.user)` which re-checks write permissions on the target entity, runs the deterministic domain service, updates recommendation status to `approved`, and writes an immutable `AuditLog`.
5. **Token Budgeting & Graceful Failure**:
   - Tracks workspace daily/monthly token usage in MongoDB.
   - When an API key is missing, quota is exceeded, or the provider fails, read-only endpoints return deterministic metric summaries alongside `aiFallback: true` and a clear user-facing status message rather than failing the page.

---

## 7. Integration Architecture

### 7.1 GitHub Integration (`backend/src/integrations/github/`)
- **Adapter Pattern**: `VcsAdapter` interface implemented by `GitHubAdapter` (leaving clean extension seams for other providers post-v1.0).
- **OAuth 2.0 Flow**:
  1. Authorized workspace admin/lead initiates `GET /api/v1/integrations/github/connect`.
  2. Backend issues signed short-lived `state` JWT encoding `{ workspaceId, userId, nonce }` and redirects to GitHub OAuth authorize URL.
  3. Callback exchanges `code` for token, encrypts access token with `AES-256-GCM` (`INTEGRATION_ENCRYPTION_KEY`), and stores in `Integrations` collection.
- **Repository Connection & Sync**:
  - Admins/leads select repositories to bind to workspace projects (`linkedRepositories`).
  - Sync fetches branches, recent commits, and pull requests; stores normalized records linked by regex task-key detection (`[A-Z]{2,10}-\d+`) plus manual UI linking.
- **Webhook Pipeline**:
  - Public endpoint `POST /api/v1/integrations/github/webhooks` validates `X-Hub-Signature-256` with `crypto.timingSafeEqual` over raw request body and webhook secret.
  - Deduplicates deliveries by `X-GitHub-Delivery`, updates commit/PR/branch state, emits `ActivityLogs` + Socket.IO `github:activity` events.
- **Failure & Revocation Recovery**:
  - GitHub `401`/`403` responses transition `Integration.status` to `revoked` or `error` with `lastError`, stop background retries, and trigger a workspace admin notification prompting OAuth reconnection.

### 7.2 Email & File Attachment Infrastructure
- **Email Transport (`integrations/email/`)**: Configurable SMTP (`nodemailer`) with safe local log/preview fallback in development when SMTP credentials are absent.
- **File Storage (`integrations/storage/`)**: `StorageProvider` interface defaulting to local encrypted/isolated directory outside web root (`backend/uploads/{workspaceId}/...`), served exclusively through authenticated/authorized download endpoints (`GET /api/v1/tasks/:id/attachments/:attachmentId`) with strict MIME allowlist (`png, jpg, jpeg, webp, pdf, txt, md, csv, docx, xlsx, zip` — blocking `.html`, `.svg` XSS vectors, `.exe`, `.sh`, `.js`), randomized UUID filenames, and max size cap (`10 MB`).

---

## 8. Scalability Architecture for ~500 Teams

| Challenge at ~500 Teams Scale | Architectural Solution |
| :--- | :--- |
| **Directory & Dropdown Explosion** | Teams, members, and projects never load unpaginated. All UI pickers (Team selector, Assignee selector, Project selector) implement debounced server-side search (`?search=&limit=20`). |
| **MongoDB Query Latency** | Every tenant collection starts compound indexes with `workspaceId` (`{ workspaceId: 1, teamId: 1 }`, `{ workspaceId: 1, projectId: 1, status: 1 }`, `{ workspaceId: 1, name: 1 }`). Queries enforce `.lean()` for read views and explicit field projections. |
| **Socket.IO Broadcast Amplification** | Never broadcast task/comment changes to `workspace:{id}`. Join fine-grained `project:{id}` and `user:{id}` rooms; support Redis pub/sub adapter when scaling to multiple Node processes. |
| **Analytics Heavy Aggregations** | Aggregations filter by indexed `workspaceId`, date window, and optional `teamId`/`projectId` in the first `$match` stage, supplemented by optional short-TTL caching invalidated on writes. |
| **AI Context Window Overflow** | AI pipelines never load all 500 teams into prompts. `contextRetriever` queries pre-filtered summary metrics and top-K relevant records for the user's explicit query/scope. |
| **Activity Log Unbounded Growth** | `ActivityLogs` and `Notifications` use cursor/keyset or capped pagination with TTL or archival indexing strategies on `createdAt`. |

---

## 9. Security Boundaries & Threat Model

### 9.1 Trust Zones
1. **Zone 0 — Untrusted Client & Public Internet**: Browsers, external GitHub webhook callers, uploaded files.
2. **Zone 1 — Edge & Transport Security**: HTTPS/TLS termination (deployment), Helmet security headers, strict CORS, rate limiting, raw-body webhook validation.
3. **Zone 2 — Identity & Session Boundary**: JWT signature verification, active user status, verified email guard, revocable session table.
4. **Zone 3 — Tenant Isolation Boundary (`workspaceId`)**: Mandatory `WorkspaceMember` verification before any workspace-scoped DB read/write.
5. **Zone 4 — Role & Resource ACL Boundary**: Workspace role (`owner`, `admin`, `member`, `guest`), Team role (`team_lead`, `team_member`, `team_observer`), Project visibility, Document/Folder ACLs (`view`, `comment`, `edit`, `manage`).
6. **Zone 5 — AI & External Integration Boundary**: Server-only secrets, AES-256-GCM encrypted OAuth tokens, prompt-injection delimiters, output ID allowlist checks, mandatory human approval for AI writes, immutable `AuditLogs`.

### 9.2 Key Threat Mitigations
- **Cross-Tenant IDOR**: Never look up a record solely by `_id` (`Task.findById(id)` alone); every query includes `{ _id: id, workspaceId: req.workspace._id }`.
- **Privilege Escalation via AI**: AI context retriever executes under the caller's exact permissions; approving an AI recommendation re-verifies write permission on the target resource.
- **Stored XSS in Docs/Comments/Attachments**: Plain JSON/Markdown rendering without raw `dangerouslySetInnerHTML` (unless sanitized via strict DOMPurify allowlist), `.svg`/`.html` blocked from inline serving, `Content-Disposition: attachment` on downloads.
- **NoSQL Injection**: Global key sanitizer stripping `$`/`.` keys + strict Zod type coercion on every query and body field.
- **Secret Leakage**: Zero secrets in `frontend/` (`VITE_*` variables strictly limited to public non-secret URLs/flags); server validates critical secrets on boot.
