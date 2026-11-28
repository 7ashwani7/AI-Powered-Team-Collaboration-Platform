# REST & Socket.IO API Reference

Base REST Prefix: `/api/v1`  
Tenant Header for Workspace-Scoped Endpoints: `X-Workspace-Id: <workspaceObjectId>`  
Authentication Header: `Authorization: Bearer <accessToken>`

---

## 1. System Health

| Method | Endpoint | Auth | Description |
| :--- | :--- | :---: | :--- |
| `GET` | `/health` | Public | Liveness check returning service uptime and environment status. |
| `GET` | `/ready` | Public | Readiness probe verifying live MongoDB connectivity (`503` if disconnected). |

---

## 2. Authentication & Sessions (`/auth`)

| Method | Endpoint | Auth | Description |
| :--- | :--- | :---: | :--- |
| `POST` | `/auth/register` | Public | Register user account, issue access/refresh tokens, dispatch verification email. |
| `POST` | `/auth/login` | Public | Authenticate credentials, issue access JWT and `httpOnly` refresh cookie. |
| `POST` | `/auth/refresh` | Cookie | Rotate refresh token and return fresh access token. |
| `POST` | `/auth/logout` | JWT | Revoke active session and clear refresh cookie. |
| `POST` | `/auth/verify-email` | Public | Verify email ownership token. |
| `POST` | `/auth/resend-verification` | JWT | Re-issue verification link. |
| `POST` | `/auth/forgot-password` | Public | Dispatch time-limited password reset token. |
| `POST` | `/auth/reset-password` | Public | Reset password and revoke all existing sessions. |
| `GET` | `/auth/me` | JWT | Get current authenticated profile and notification/theme preferences. |
| `PATCH` | `/auth/me/preferences` | JWT | Update theme (`light`, `dark`, `system`) or profile settings. |
| `GET` | `/auth/sessions` | JWT | List active non-revoked sessions. |
| `DELETE` | `/auth/sessions/:sessionId` | JWT | Revoke a specific session. |

---

## 3. Workspaces & Teams (`/workspaces`, `/teams`)

| Method | Endpoint | Auth / Workspace | Description |
| :--- | :--- | :---: | :--- |
| `GET` | `/workspaces` | JWT | List all active workspaces the user belongs to. |
| `POST` | `/workspaces` | JWT (Verified) | Create a new workspace with creator as owner. |
| `POST` | `/workspaces/invitations/accept` | JWT | Accept workspace invitation token matching user email. |
| `GET` | `/workspaces/:workspaceId` | Workspace | Fetch active workspace configuration & settings. |
| `PATCH` | `/workspaces/:workspaceId` | Owner/Admin | Update workspace name, description, settings, or permissions. |
| `GET` | `/workspaces/:workspaceId/members` | Workspace | Paginated workspace member directory. |
| `PATCH` | `/workspaces/:workspaceId/members/:memberId/role` | Owner/Admin | Update member workspace role (protects sole owner). |
| `DELETE` | `/workspaces/:workspaceId/members/:memberId` | Owner/Admin | Remove member cleanly. |
| `POST` | `/workspaces/:workspaceId/invitations` | Owner/Admin | Invite user by email with assigned role and team list. |
| `GET` | `/workspaces/:workspaceId/invitations` | Owner/Admin | List active pending invitations. |
| `DELETE` | `/workspaces/:workspaceId/invitations/:invitationId` | Owner/Admin | Revoke pending invitation. |
| `GET` | `/teams` | Workspace | Paginated search across ~500+ teams cleanly scoped by workspace. |
| `POST` | `/teams` | Owner/Admin/Permitted | Create a new team with code & department. |
| `GET` | `/teams/:teamId` | Workspace | Fetch team overview, members, and activity. |
| `PATCH` | `/teams/:teamId` | Team Lead/Admin | Update team metadata or archive status. |
| `POST` | `/teams/:teamId/members` | Team Lead/Admin | Assign workspace member into team (`team_lead`, `team_member`, `team_observer`). |
| `PATCH` | `/teams/:teamId/members/:userId` | Team Lead/Admin | Change team member role. |
| `DELETE` | `/teams/:teamId/members/:userId` | Team Lead/Admin | Remove member from team. |

---

## 4. Dashboard, Projects & Tasks (`/dashboard`, `/projects`, `/tasks`)

- `GET /dashboard`: Aggregates overview counts, recent projects, my tasks, upcoming deadlines, activity, unread notifications, and latest AI insights/recommendations strictly scoped by ACLs.
- **Projects:** `GET /projects`, `POST /projects`, `GET /projects/:projectId`, `PATCH /projects/:projectId`, `POST /projects/:projectId/archive`, `POST /projects/:projectId/restore`.
- **Tasks:** `GET /tasks`, `POST /tasks`, `GET /tasks/:taskId`, `PATCH /tasks/:taskId`, `DELETE /tasks/:taskId`.
- **Subtasks, Dependencies, Comments & Attachments:**
  - `POST/PATCH/DELETE /tasks/:taskId/subtasks(/:subtaskId)`
  - `POST/DELETE /tasks/:taskId/dependencies`
  - `POST/PATCH/DELETE /tasks/:taskId/comments(/:commentId)`
  - `POST /tasks/:taskId/attachments`, `GET/DELETE /tasks/:taskId/attachments/:attachmentId`

---

## 5. Meetings, Documents & GitHub (`/meetings`, `/folders`, `/documents`, `/integrations/github`)

- **Meetings:** `GET /meetings`, `POST /meetings`, `GET /meetings/:meetingId`, `PATCH /meetings/:meetingId`, `PUT /meetings/:meetingId/rsvp`, `PUT /meetings/:meetingId/notes`, `POST /meetings/:meetingId/action-items`, `POST /meetings/:meetingId/action-items/:itemId/convert`.
- **Documents & Folders:** `GET/POST /folders`, `PATCH/DELETE /folders/:folderId`, `GET/POST /documents`, `GET/PATCH/DELETE /documents/:documentId`, `PUT /documents/:documentId/permissions`, `GET /documents/:documentId/versions`, `POST /documents/:documentId/restore`.
- **GitHub:** `GET /integrations/github/status`, `GET /integrations/github/connect`, `GET /integrations/github/callback`, `DELETE /integrations/github/disconnect`, `GET /integrations/github/repositories`, `POST /integrations/github/repositories/link`, `POST /integrations/github/repositories/unlink`, `POST /integrations/github/sync`, `GET /integrations/github/activities`, `POST /integrations/github/activities/:activityId/link-task`, `POST /integrations/github/webhooks` (raw HMAC SHA-256).

---

## 6. Notifications & Real-Time Socket.IO (`/notifications`)

- **REST:** `GET /notifications`, `POST /notifications/mark-all-read`, `POST /notifications/:notificationId/read`, `GET /notifications/preferences`, `PUT /notifications/preferences`, `POST /notifications/check-reminders`.
- **Socket.IO Events:**
  - Client -> Server: `workspace:subscribe`, `project:subscribe`, `project:unsubscribe`
  - Server -> Client: `notification:new`, `task:created`, `task:updated`, `comment:created`, `project:updated`, `project:created`, `meeting:updated`, `github:activity`, `ai:insight_created`.

---

## 7. AI Intelligence & Analytics (`/ai`, `/analytics`)

- **AI Endpoints:**
  - `GET /ai/status` (non-secret provider state & daily token quota usage)
  - `GET /ai/insights`, `GET /ai/recommendations`
  - `POST /ai/assistant` (Capability 1)
  - `POST /ai/projects/:projectId/health` (Capability 2)
  - `POST /ai/blockers` (Capability 3)
  - `POST /ai/risks` (Capability 4)
  - `POST /ai/meetings/:meetingId/analyze` (Capability 5)
  - `POST /ai/documents/:documentId/analyze` (Capability 6)
  - `POST /ai/recommendations/:recommendationId/review` (Capability 7: requires `{ decision: 'approve', confirm: true }` before mutating domain entities & logging `AuditLog`)
- **Analytics Endpoints:**
  - `GET /analytics?days=30&projectId=&teamId=`
  - `GET /analytics/export?format=csv|json&days=30&projectId=&teamId=` (escaped against CSV formula injection)
