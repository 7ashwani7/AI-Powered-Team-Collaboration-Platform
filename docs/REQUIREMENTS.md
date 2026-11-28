# Functional, Non-Functional & Acceptance Requirements

**Document Version:** 1.0  
**Phase:** 01 — Requirements and Product Planning  

---

## 1. Functional Requirements

### 1.1 Module A — Authentication & Authorization (`FR-AUTH`)
- **`FR-AUTH-01`**: Users can register with full name, valid unique email, and strong password (minimum 8 chars, mixed case, digit, symbol). Passwords are salted and hashed server-side before storage.
- **`FR-AUTH-02`**: Registration issues a time-limited, single-use hashed email verification token. Unverified users cannot access sensitive workspace administration or integration endpoints and see a clear verification prompt with resend capability.
- **`FR-AUTH-03`**: Login validates credentials, rejects locked/inactive accounts with non-enumerating errors, issues signed JWT credentials (`accessToken` + secure refresh/session mechanism), and records session metadata (`Session` / token version).
- **`FR-AUTH-04`**: Logout invalidates the current session/refresh token server-side and clears client auth state.
- **`FR-AUTH-05`**: Forgot password generates an expiring, single-use hashed reset token; resetting the password updates the hash and revokes all prior active sessions.
- **`FR-AUTH-06`**: Users can view active sessions and terminate individual sessions or all other sessions.
- **`FR-AUTH-07`**: Middleware enforces authentication, email verification where required, and RBAC across every protected route.

### 1.2 Module B — Workspace Management (`FR-WS`)
- **`FR-WS-01`**: Authenticated verified users can create a workspace, automatically becoming `owner` in `WorkspaceMembers`.
- **`FR-WS-02`**: Workspace `owner` and `admin` can update workspace name, description, timezone, default member permissions, and AI/integration settings.
- **`FR-WS-03`**: Workspace `owner` and `admin` can invite members via email with a specified workspace role (`admin`, `member`, `guest`). Invited users accept via signed invite token; existing users join seamlessly on acceptance.
- **`FR-WS-04`**: Authorized admins can view paginated workspace members, change member roles (respecting owner protections), and remove members (which cascades cleanup of active team/project/session access in that workspace).
- **`FR-WS-05`**: Users belonging to multiple workspaces can switch active workspace via a workspace switcher; all API calls and Socket.IO subscriptions immediately scope to the newly selected `workspaceId`.

### 1.3 Module C — Team Management (`FR-TEAM`)
- **`FR-TEAM-01`**: Authorized members can create teams (`name`, `code`, `description`) and edit team details within the active workspace.
- **`FR-TEAM-02`**: Team listings support server-side search, sorting, and pagination to handle ~500 teams per workspace without UI degradation.
- **`FR-TEAM-03`**: Team leads and workspace admins can add workspace members to a team, assign team roles (`team_lead`, `team_member`, `team_observer`), and remove members.
- **`FR-TEAM-04`**: Each team provides a Team Overview view displaying team members, assigned projects, active task summary, and a chronological Team Activity timeline computed from real `ActivityLogs`.

### 1.4 Module D — Project Management (`FR-PROJ`)
- **`FR-PROJ-01`**: Authorized users can create and update projects with `name`, `key`, `description`, `priority`, `status`, `startDate`, `dueDate`, `visibility`, and `assignedTeams`.
- **`FR-PROJ-02`**: Projects can be archived and restored; archived projects default to hidden in active lists but remain queryable via archive filters and historical analytics.
- **`FR-PROJ-03`**: Project progress (`0–100%`) is computed automatically from actual associated tasks (`completedTasks / totalTasks`); projects with zero tasks explicitly report `0%` with an empty-task state.
- **`FR-PROJ-04`**: Every project view displays a real-time Project Activity Timeline aggregating task updates, meeting links, document edits, GitHub events, and status transitions.

### 1.5 Module E — Task Management (`FR-TASK`)
- **`FR-TASK-01`**: Users with project write access can create, update, and soft/hard delete tasks containing `title`, `description`, `status`, `priority`, `assignees`, `dueDate`, `labels`, and `estimatedHours`.
- **`FR-TASK-02`**: Task statuses (`todo`, `in_progress`, `in_review`, `blocked`, `done`) are manageable across three synchronized views: **Kanban Board**, **List View**, and **Calendar View**.
- **`FR-TASK-03`**: Tasks support ordered **Subtasks** (create, toggle complete, delete, reorder).
- **`FR-TASK-04`**: Tasks support directional **Dependencies** (`blocks` / `blockedBy`) with server-side cycle detection rejecting circular dependencies (`400 Bad Request`).
- **`FR-TASK-05`**: Tasks support threaded **Comments** with edit/delete by comment author (or admin) and `@mention` notifications.
- **`FR-TASK-06`**: Tasks support validated **Attachments** enforcing MIME type allowlists, max file size limits, safe filenames, and workspace/project access checks on download.

### 1.6 Module F — Meeting Management (`FR-MEET`)
- **`FR-MEET-01`**: Users can schedule meetings with `title`, `scheduledAt`, `durationMinutes`, optional `projectId`/`teamId`, `meetingUrl`, structured `agenda` items, and `participants`.
- **`FR-MEET-02`**: Participants can view agendas, update attendance status, and read/edit `MeetingNotes` (notes body and/or pasted transcript).
- **`FR-MEET-03`**: Meetings record structured `actionItems` (`title`, `assigneeId`, `dueDate`, `status`, `linkedTaskId`).
- **`FR-MEET-04`**: Users with write permissions can convert any meeting action item into a real Task inside a chosen project with a single confirmed action, storing bidirectional `linkedTaskId` / `sourceMeetingId` references.
- **`FR-MEET-05`**: Past meetings remain browsable in Meeting History filtered by project, team, or date range.

### 1.7 Module G — Document Management (`FR-DOC`)
- **`FR-DOC-01`**: Users can create, rename, move, and organize hierarchical `Folders` scoped to the workspace, a team, or a project.
- **`FR-DOC-02`**: Users can create and edit structured documents stored in MongoDB, linking them optionally to teams or projects.
- **`FR-DOC-03`**: Document owners and `manage`-level collaborators can configure sharing scope (`private`, `team`, `workspace`, `custom`) and per-user/per-team access (`view`, `comment`, `edit`, `manage`).
- **`FR-DOC-04`**: Saving edits creates a persisted snapshot in version history (`versionNumber`, `contentSnapshot`, `editedBy`, `changeSummary`, `createdAt`); authorized editors can inspect prior versions and restore one as a new version.
- **`FR-DOC-05`**: Document search queries titles, content, and tags, strictly filtering results server-side against the caller's effective ACL permissions.

### 1.8 Module H — Code Activity & GitHub Integration (`FR-GH`)
- **`FR-GH-01`**: Workspace admins/authorized leads can connect GitHub via OAuth 2.0 (state parameter CSRF protection, encrypted token storage at rest).
- **`FR-GH-02`**: Authorized users can list accessible GitHub repositories and link selected repositories to workspace projects.
- **`FR-GH-03`**: Platform syncs and displays branches, commits, pull requests (open/merged/closed, author, branch, timestamp), and repository activity events.
- **`FR-GH-04`**: Commits and PRs are automatically linked to Tasks when commit messages, branch names, or PR titles contain a matching task key (e.g., `PROJ-142`), and also support manual linking/unlinking.
- **`FR-GH-05`**: Incoming GitHub webhooks (`X-Hub-Signature-256`) are verified using HMAC SHA-256 against the stored per-integration webhook secret before processing updates.
- **`FR-GH-06`**: Revoked GitHub tokens, expired permissions, or network failures mark the integration state cleanly (`degraded` / `revoked`), log diagnostics, and prompt reconnection without throwing unhandled crashes.

### 1.9 Module I — Notifications & Real-Time Features (`FR-NOTIF`)
- **`FR-NOTIF-01`**: Socket.IO authenticates connections via JWT, verifies workspace membership, and joins scoped rooms (`user:{id}`, `workspace:{id}`, `project:{id}`).
- **`FR-NOTIF-02`**: Platform generates notifications for task assignments, mentions, upcoming deadline reminders, project updates, meeting reminders/invites, team invitations, and pending AI recommendations.
- **`FR-NOTIF-03`**: Users can view notification history, filter unread/all, mark individual notifications read, and mark all read.
- **`FR-NOTIF-04`**: Users can configure notification preferences per event type (in-app real-time, reminder lead time, email digest/alerts where configured).

### 1.10 Module J — Analytics & Reporting (`FR-ANLYT`)
- **`FR-ANLYT-01`**: All analytics endpoints aggregate directly from live MongoDB collections (`Projects`, `Tasks`, `Teams`, `ActivityLogs`, `AIInsights`) scoped by `workspaceId` and user authorization.
- **`FR-ANLYT-02`**: Provides metrics and visualizations for:
  - Project progress & health breakdown
  - Task completion trends & status distribution
  - Team workload & individual assignee capacity distribution
  - Deadline performance (on-time vs. overdue vs. upcoming)
  - Cross-module activity trends
- **`FR-ANLYT-03`**: Analytics views support date range, team, and project filters and show honest empty states when a filter produces zero matching records.

### 1.11 Module K — AI Intelligence System (`FR-AI`)
- **`FR-AI-01` (Provider Abstraction & Security)**: AI calls route exclusively through a modular backend AI service supporting configurable providers (`openai`, `gemini`, `anthropic`, or custom endpoint) via environment configuration; zero API keys exist in frontend bundles.
- **`FR-AI-02` (Workspace Assistant)**: Answers natural-language questions about workspace projects, tasks, teams, and recent activity using permission-filtered retrieval, returning grounded citations/links to real records.
- **`FR-AI-03` (Project Health Analysis)**: Analyzes task completion rate, overdue tasks, dependency blocks, and activity stagnation to generate structured health reports (`healthy`, `at_risk`, `critical`) with human-readable explanations stored in `AIInsights`.
- **`FR-AI-04` (Blocker Detection)**: Identifies blocked tasks, multi-hop dependency bottlenecks, repeated deadline slips, and stalled PRs linked to open tasks.
- **`FR-AI-05` (Risk Detection)**: Detects upcoming deadline clustering, overloaded team members (exceeding configurable active task thresholds), and inactive projects (zero recent activity).
- **`FR-AI-06` (Meeting Intelligence)**: Summarizes meeting notes/transcripts, extracts proposed action items with suggested assignees/due dates, and links outcomes to projects/tasks.
- **`FR-AI-07` (Document Intelligence)**: Summarizes documents, extracts key requirements/decisions, and answers Q&A strictly over documents the caller is authorized to view.
- **`FR-AI-08` (Recommendations & Mandatory Approval)**: Proposes actionable recommendations (`AIRecommendations` with `pending` status). Applying a recommendation (e.g., creating tasks, reprioritizing, reassigning) requires explicit user confirmation, re-verifies resource write permission at approval time, executes deterministically, and writes an `AuditLog`.
- **`FR-AI-09` (Resilience & Token Controls)**: Enforces per-workspace/user rate & token limits, sanitizes user/document inputs against prompt injection, and returns clear degraded fallback responses when an AI provider fails or is unconfigured.

---

## 2. Non-Functional Requirements (`NFR`)

### 2.1 Scalability & Performance
- **`NFR-SCALE-01`**: Database collections must use compound indexes leading with `workspaceId` (e.g., `{ workspaceId: 1, teamId: 1 }`, `{ workspaceId: 1, projectId: 1, status: 1 }`) to sustain ~500 teams and 100k+ tasks efficiently.
- **`NFR-SCALE-02`**: All list endpoints (teams, members, tasks, docs, notifications, activity logs) must enforce server-side pagination (`page`/`limit` or cursor) with safe max page sizes (`<= 100`).
- **`NFR-PERF-01`**: Standard CRUD API endpoints should respond in `< 300ms` p95 under normal workspace load; heavy analytics aggregations use indexed MongoDB pipelines.
- **`NFR-PERF-02`**: Frontend routes and heavy chart/editor views use React lazy loading (`React.lazy` + `Suspense`) to keep initial bundle loads lean.

### 2.2 Security & Tenant Isolation
- **`NFR-SEC-01`**: Every workspace-scoped query must inject `workspaceId` from validated membership context—never trusting unvalidated client-supplied cross-tenant IDs.
- **`NFR-SEC-02`**: Passwords hashed with `bcryptjs` / `argon2`; sensitive tokens (reset, verification, webhook secrets, OAuth tokens) hashed or encrypted before storage.
- **`NFR-SEC-03`**: Input validation enforced via dedicated validator schemas (e.g., `joi` / `zod` / `express-validator`) on all request bodies, params, and query strings.
- **`NFR-SEC-04`**: Protection against XSS, NoSQL operator injection (`$gt`, `$ne` sanitization), CSRF/CORS misconfigurations, brute-force attacks (rate limiting on auth & AI routes), and oversized payloads.
- **`NFR-SEC-05`**: File uploads validate magic bytes/MIME allowlist, size limits, and sanitize file names; no executable scripts served inline.
- **`NFR-SEC-06`**: AI prompt construction strictly separates system instructions from untrusted user/document content (`delimiter/role framing`) and validates structured JSON outputs before rendering or storing recommendations.

### 2.3 UI/UX, Accessibility & Theme Compliance
- **`NFR-UX-01`**: Complete **Light Mode** and **Dark Mode** across every route, modal, table, chart, and empty/error state; respects OS `prefers-color-scheme` on first visit and persists manual user preference in `localStorage` (and user profile if logged in).
- **`NFR-UX-02`**: WCAG 2.1 AA minimum contrast (`>= 4.5:1` normal text, `>= 3:1` large text/UI components) in both Light and Dark modes.
- **`NFR-UX-03`**: Strict compliance with UI bans: zero purple gradients, zero pill-shaped buttons (`rounded-full` prohibited on action buttons), zero emoji icons (use `lucide-react` exclusively), zero fake metrics/testimonials, zero generic AI stock images, zero unnecessary glassmorphism, zero "Made with AI" badges.
- **`NFR-UX-04`**: Full responsiveness across desktop (`>= 1280px`), tablet (`768px–1279px`), and mobile (`360px–767px`), plus keyboard accessibility for modals, dropdowns, and task boards.

### 2.4 Code Quality & Maintainability
- **`NFR-MAINT-01`**: Pure JavaScript and JSX only (`*.js`, `*.jsx`); zero `.ts`/`.tsx` files.
- **`NFR-MAINT-02`**: Modular monorepo (`frontend/`, `backend/`, `docs/`, `tests/`) with ESLint + Prettier formatting rules enforced cleanly.
- **`NFR-MAINT-03`**: Comprehensive automated test coverage (unit, API integration, auth/RBAC/tenant isolation, security boundaries, and critical UI workflows) verified before Phase 17 exit.

---

## 3. Master Acceptance Criteria (`AC`)

A phase or module cannot be marked `COMPLETED` unless all corresponding acceptance criteria pass verification:

| Area | Acceptance Criteria |
| :--- | :--- |
| **Auth & RBAC** | Unauthenticated requests to protected routes return `401`. Unauthorized role/cross-workspace requests return `403`. Email verification, password reset, and logout revocation work end-to-end. |
| **Workspace & ~500 Teams** | Creating a workspace isolates all data under its `workspaceId`. Seeding/querying 500 teams paginates and searches smoothly without UI freeze or unindexed full scans. Switching workspaces updates all views cleanly. |
| **Dashboard & Analytics** | All displayed numbers match live MongoDB state. Deleting/completing a task updates dashboard counts and analytics percentages accurately. Zero hardcoded or fabricated figures exist. |
| **Projects & Tasks** | Project progress updates dynamically as tasks change status. Kanban, List, and Calendar views reflect identical underlying task records. Circular task dependencies are rejected cleanly. |
| **Meetings & Documents** | Meeting action items convert into tracked tasks with audit links. Document ACLs block unauthorized reads and search hits. Version history restores prior content accurately. |
| **GitHub Integration** | Invalid webhook HMAC signatures return `401/403`. Linked commits/PRs appear on associated projects/tasks. Revoked OAuth token triggers graceful UI warning rather than server error. |
| **Real-Time Notifications** | Assigning a task or mentioning a user pushes a real-time Socket.IO event only to authorized target users within the same workspace. Marking read persists across reloads. |
| **AI Intelligence** | AI endpoints fail gracefully if provider keys are missing/rate-limited. AI Document Q&A cannot leak unauthorized documents. Consequential AI recommendations stay `pending` until explicitly approved by an authorized user and leave an `AuditLog` entry. |
| **UI & Themes** | All pages render cleanly in both Light and Dark modes at mobile, tablet, and desktop widths. Zero prohibited visual patterns exist; every button executes real behavior. |
