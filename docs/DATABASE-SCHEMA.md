# MongoDB Database Schema & Tenant Isolation Specification

**Document Version:** 1.0  
**Phase:** 03 — Database Design  
**Dependencies:** Phase 01 (`USER-ROLES.md`, `REQUIREMENTS.md`), Phase 02 (`ARCHITECTURE.md`)  

---

## 1. Core Database Design Principles

1. **Multi-Tenant Isolation (`workspaceId` First):** Every tenant-scoped collection carries a non-null `workspaceId` (`ObjectId` referencing `Workspaces`) as the leading key of its primary compound indexes. Service queries must **never** look up tenant records by `_id` alone—every filter binds `{ _id, workspaceId }`.
2. **~500-Team Unified Workspace Scalability:**
   - Membership joins (`WorkspaceMembers`, `TeamMembers`) are stored in dedicated normalized join collections rather than unbounded arrays inside `Users` or `Workspaces`, avoiding MongoDB's 16 MB BSON limit and keeping updates atomic.
   - Frequently queried foreign keys and filter combinations (`workspaceId + teamId`, `workspaceId + projectId + status`, `workspaceId + assignees + dueDate`) have dedicated compound indexes.
3. **16 MB Document Protection:** High-cardinality child records (`Subtasks`, `Comments`, `DocumentVersions`, `CodeActivities`, `ActivityLogs`, `AuditLogs`, `AIInsights`) live in separate collections rather than growing arrays embedded inside parent documents.
4. **Secret & Token Hygiene:** Password hashes, refresh token hashes, email verification tokens, password reset tokens, and encrypted GitHub OAuth tokens are marked `select: false` (or stored hashed/encrypted with AES-256-GCM) so accidental `.toJSON()` serialization never leaks credentials.
5. **Immutable Auditability vs. Operational Feeds:** User-facing timelines live in `ActivityLogs`, while security-sensitive and AI-recommendation execution records live in append-only `AuditLogs`.

---

## 2. Entity Relationship Overview

```mermaid
erDiagram
    Users ||--o{ Sessions : owns
    Users ||--o{ WorkspaceMembers : joins
    Workspaces ||--o{ WorkspaceMembers : contains
    Workspaces ||--o{ WorkspaceInvitations : issues
    Workspaces ||--o{ Teams : houses_approx_500
    Teams ||--o{ TeamMembers : includes
    Users ||--o{ TeamMembers : participates
    Workspaces ||--o{ Projects : scopes
    Teams }o--o{ Projects : assigned_to
    Projects ||--o{ Tasks : contains
    Tasks ||--o{ Subtasks : decomposes_into
    Tasks ||--o{ Comments : receives
    Tasks }o--o{ Tasks : depends_on
    Workspaces ||--o{ Meetings : schedules
    Projects ||--o{ Meetings : contextualizes
    Meetings ||--o{ MeetingNotes : captures
    Meetings ||--o{ Tasks : generates_from_action_items
    Workspaces ||--o{ Folders : organizes
    Folders ||--o{ Folders : nests
    Folders ||--o{ Documents : contains
    Documents ||--o{ DocumentVersions : snapshots
    Workspaces ||--o{ Integrations : configures
    Projects ||--o{ CodeActivities : syncs
    Tasks }o--o{ CodeActivities : links_to
    Workspaces ||--o{ Notifications : dispatches
    Users ||--o{ Notifications : receives
    Workspaces ||--o{ AIInsights : records
    Workspaces ||--o{ AIRecommendations : proposes
    Workspaces ||--o{ ActivityLogs : tracks
    Workspaces ||--o{ AuditLogs : audits
```

---

## 3. Identity & Multi-Tenant Workspace Collections

### 3.1 `Users`
Global user identity account (not scoped to a single workspace; a user can belong to multiple workspaces).

| Field | Type | Validation / Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Auto-generated | Primary key |
| `name` | `String` | Required, trim, `minlength: 2`, `maxlength: 100` | Display name |
| `email` | `String` | Required, unique, lowercase, trim, RFC-valid email regex | Primary login identifier |
| `passwordHash` | `String` | Required, `select: false` | Salted bcrypt hash |
| `avatarUrl` | `String` | Optional, valid URL or null | Never generic stock photo |
| `jobTitle` | `String` | Optional, trim, `maxlength: 100` | Enterprise profile metadata |
| `accountStatus` | `String` | Enum: `['active', 'suspended', 'deleted']`, default `'active'` | Enforced on every JWT auth |
| `isEmailVerified` | `Boolean` | Default `false` | Required for admin/AI/integrations |
| `emailVerificationTokenHash` | `String` | Optional, `select: false` | SHA-256 hash of one-time token |
| `emailVerificationExpiresAt` | `Date` | Optional, `select: false` | Token expiry (24h) |
| `passwordResetTokenHash` | `String` | Optional, `select: false` | SHA-256 hash of reset token |
| `passwordResetExpiresAt` | `Date` | Optional, `select: false` | Token expiry (1h) |
| `tokenVersion` | `Number` | Default `0`, min `0` | Incremented on password reset/revoke-all |
| `preferences.theme` | `String` | Enum: `['system', 'light', 'dark']`, default `'system'` | Synced with frontend ThemeContext |
| `preferences.notifications` | `Object` | Booleans for `inApp`, `email`, `taskAssigned`, `mentions`, `deadlines`, `meetings`, `aiRecommendations` | Default `true` |
| `lastActiveWorkspaceId` | `ObjectId` | Ref `'Workspaces'`, default `null` | Last opened workspace convenience |
| `lastLoginAt` | `Date` | Optional | Security tracking |
| `createdAt`, `updatedAt` | `Date` | Mongoose `timestamps: true` | Audit metadata |

- **Indexes:** `{ email: 1 }` (`unique: true`), `{ accountStatus: 1 }`.
- **Ownership & Isolation:** Owned solely by the authenticated user; public projection exposes only `_id`, `name`, `email`, `avatarUrl`, `jobTitle` to co-members of a shared workspace.

---

### 3.2 `Sessions` *(Supporting Auth Collection)*
Tracks active refresh sessions per device/browser for revocability (`FEAT-AUTH-05`).

| Field | Type | Validation / Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Auto-generated | Primary key |
| `userId` | `ObjectId` | Ref `'Users'`, required | Session owner |
| `refreshTokenHash` | `String` | Required, `select: false` | SHA-256 hash of refresh token |
| `userAgent` | `String` | Optional, `maxlength: 300` | Device identification |
| `ipAddress` | `String` | Optional, `maxlength: 64` | Masked/logged client IP |
| `isRevoked` | `Boolean` | Default `false` | Instant logout/revocation flag |
| `expiresAt` | `Date` | Required | TTL expiration timestamp |
| `lastUsedAt` | `Date` | Default `Date.now` | Activity tracking |
| `createdAt`, `updatedAt` | `Date` | `timestamps: true` | — |

- **Indexes:** `{ userId: 1, isRevoked: 1 }`, `{ refreshTokenHash: 1 }`, `{ expiresAt: 1 }` (`expireAfterSeconds: 0` TTL auto-cleanup).

---

### 3.3 `Workspaces`
Root tenant boundary supporting unified workspaces (~500 teams per workspace).

| Field | Type | Validation / Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Auto-generated | Tenant key (`workspaceId`) |
| `name` | `String` | Required, trim, `minlength: 2`, `maxlength: 100` | Organization/workspace title |
| `slug` | `String` | Required, unique, lowercase, `match: /^[a-z0-9-]+$/`, `maxlength: 64` | URL-safe identifier |
| `description` | `String` | Optional, trim, `maxlength: 1000` | Workspace summary |
| `ownerId` | `ObjectId` | Ref `'Users'`, required | Current workspace owner |
| `settings.timezone` | `String` | Default `'UTC'` | Default deadline/calendar timezone |
| `settings.allowMemberTeamCreation` | `Boolean` | Default `true` | Policy override (`FEAT-WS-05`) |
| `settings.allowLeadRepoLinking` | `Boolean` | Default `true` | Policy for `team_lead` GitHub linking |
| `settings.aiEnabled` | `Boolean` | Default `true` | Master AI kill switch for workspace |
| `settings.overloadTaskThreshold` | `Number` | Default `10`, min `1`, max `100` | Used by AI Risk Detection |
| `settings.inactiveProjectDays` | `Number` | Default `14`, min `3`, max `180` | Used by AI Risk Detection |
| `isArchived` | `Boolean` | Default `false` | Soft archival |
| `createdAt`, `updatedAt` | `Date` | `timestamps: true` | — |

- **Indexes:** `{ slug: 1 }` (`unique: true`), `{ ownerId: 1 }`.
- **Ownership & Isolation:** Transferable only by `ownerId`. Every query for workspace data validates caller membership in `WorkspaceMembers`.

---

### 3.4 `WorkspaceMembers`
Links `Users` to `Workspaces` with workspace-level RBAC role.

| Field | Type | Validation / Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Auto-generated | Primary key |
| `workspaceId` | `ObjectId` | Ref `'Workspaces'`, required | Tenant scope |
| `userId` | `ObjectId` | Ref `'Users'`, required | Member account |
| `role` | `String` | Enum: `['owner', 'admin', 'member', 'guest']`, required, default `'member'` | Layer-2 RBAC role |
| `status` | `String` | Enum: `['active', 'suspended']`, default `'active'` | Workspace-local status |
| `invitedBy` | `ObjectId` | Ref `'Users'`, default `null` | Audit lineage |
| `joinedAt` | `Date` | Default `Date.now` | Membership timestamp |
| `createdAt`, `updatedAt` | `Date` | `timestamps: true` | — |

- **Indexes:** `{ workspaceId: 1, userId: 1 }` (`unique: true`), `{ userId: 1, status: 1 }` (workspace switcher lookup), `{ workspaceId: 1, role: 1, status: 1 }`.
- **Validation Rule:** A workspace must always retain at least one active `owner`.

---

### 3.5 `WorkspaceInvitations` *(Supporting Onboarding Collection)*
Manages pending email invitations to join a workspace.

| Field | Type | Validation / Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Auto-generated | Primary key |
| `workspaceId` | `ObjectId` | Ref `'Workspaces'`, required | Target tenant |
| `email` | `String` | Required, lowercase, trim | Invitee email |
| `role` | `String` | Enum: `['admin', 'member', 'guest']`, default `'member'` | Assigned role upon accept |
| `teamIds` | `[ObjectId]` | Refs `'Teams'`, default `[]` | Optional pre-assigned teams |
| `tokenHash` | `String` | Required, `select: false` | SHA-256 hashed invite token |
| `invitedBy` | `ObjectId` | Ref `'Users'`, required | Inviting admin/owner |
| `status` | `String` | Enum: `['pending', 'accepted', 'revoked', 'expired']`, default `'pending'` | State machine |
| `expiresAt` | `Date` | Required | Expiration (7 days default) |
| `acceptedAt` | `Date` | Optional | Completion timestamp |
| `createdAt`, `updatedAt` | `Date` | `timestamps: true` | — |

- **Indexes:** `{ workspaceId: 1, email: 1, status: 1 }`, `{ tokenHash: 1 }`, `{ expiresAt: 1 }`.

---

## 4. Team & Project Management Collections

### 4.1 `Teams`
Supports ~500 concurrent teams within a single workspace.

| Field | Type | Validation / Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Auto-generated | Primary key |
| `workspaceId` | `ObjectId` | Ref `'Workspaces'`, required | Tenant boundary |
| `name` | `String` | Required, trim, `minlength: 2`, `maxlength: 100` | Team display name |
| `code` | `String` | Required, uppercase, trim, `match: /^[A-Z0-9_-]{2,16}$/` | Short team identifier (e.g., `CHK-CORE`) |
| `description` | `String` | Optional, trim, `maxlength: 1000` | Team charter |
| `department` | `String` | Optional, trim, `maxlength: 80` | Enables filtering across 500 teams |
| `createdBy` | `ObjectId` | Ref `'Users'`, required | Creator |
| `isArchived` | `Boolean` | Default `false` | Soft archive |
| `memberCount` | `Number` | Default `0`, min `0` | Denormalized counter maintained atomically |
| `createdAt`, `updatedAt` | `Date` | `timestamps: true` | — |

- **Indexes:**
  - `{ workspaceId: 1, code: 1 }` (`unique: true`)
  - `{ workspaceId: 1, name: 1 }` (`unique: true`)
  - `{ workspaceId: 1, isArchived: 1, department: 1, name: 1 }` (paginated directory filter across ~500 teams)
  - Text index `{ name: 'text', code: 'text', department: 'text' }` (paired with `workspaceId` equality match)

---

### 4.2 `TeamMembers`
Normalized team membership mapping users to one or more of the ~500 teams.

| Field | Type | Validation / Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Auto-generated | Primary key |
| `workspaceId` | `ObjectId` | Ref `'Workspaces'`, required | Denormalized for strict tenant queries |
| `teamId` | `ObjectId` | Ref `'Teams'`, required | Team reference |
| `userId` | `ObjectId` | Ref `'Users'`, required | Must also exist in `WorkspaceMembers` |
| `role` | `String` | Enum: `['team_lead', 'team_member', 'team_observer']`, default `'team_member'` | Layer-3 team role |
| `addedBy` | `ObjectId` | Ref `'Users'`, required | Audit trail |
| `createdAt`, `updatedAt` | `Date` | `timestamps: true` | — |

- **Indexes:**
  - `{ workspaceId: 1, teamId: 1, userId: 1 }` (`unique: true`)
  - `{ workspaceId: 1, userId: 1, role: 1 }` (fast lookup of all teams a user belongs to)
  - `{ workspaceId: 1, teamId: 1, role: 1 }`

---

### 4.3 `Projects`
Work initiatives connecting teams, tasks, meetings, documents, and code repositories.

| Field | Type | Validation / Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Auto-generated | Primary key |
| `workspaceId` | `ObjectId` | Ref `'Workspaces'`, required | Tenant boundary |
| `name` | `String` | Required, trim, `minlength: 2`, `maxlength: 140` | Project title |
| `key` | `String` | Required, uppercase, trim, `match: /^[A-Z][A-Z0-9]{1,9}$/` | Prefix for task keys (e.g., `CORE`, `PAY`) |
| `description` | `String` | Optional, trim, `maxlength: 5000` | Scope & objectives |
| `status` | `String` | Enum: `['planning', 'active', 'at_risk', 'on_hold', 'completed', 'archived']`, default `'planning'` | Lifecycle state |
| `priority` | `String` | Enum: `['low', 'medium', 'high', 'critical']`, default `'medium'` | Delivery priority |
| `visibility` | `String` | Enum: `['workspace', 'team', 'private']`, default `'team'` | Layer-4 project ACL |
| `assignedTeams` | `[ObjectId]` | Refs `'Teams'`, default `[]` | Multi-team assignment |
| `explicitMembers` | `[ObjectId]` | Refs `'Users'`, default `[]` | Required for `private` visibility or cross-team guests |
| `ownerId` | `ObjectId` | Ref `'Users'`, required | Project lead / creator |
| `startDate` | `Date` | Optional | Schedule start |
| `dueDate` | `Date` | Optional, validated `>= startDate` if both present | Target deadline |
| `taskSequence` | `Number` | Default `0`, min `0` | Atomic counter (`$inc`) for unique `PROJ-101` task keys |
| `progressStats.totalTasks` | `Number` | Default `0`, min `0` | Maintained from actual `Tasks` |
| `progressStats.completedTasks` | `Number` | Default `0`, min `0` | Maintained from actual `Tasks` |
| `progressStats.progressPercent` | `Number` | Default `0`, min `0`, max `100` | Computed strictly as `round((completed / total) * 100)` or `0` |
| `lastActivityAt` | `Date` | Default `Date.now` | Used by AI Risk Detection (`inactiveProjectDays`) |
| `archivedAt` | `Date` | Optional | Set when status becomes `'archived'` |
| `createdAt`, `updatedAt` | `Date` | `timestamps: true` | — |

- **Indexes:**
  - `{ workspaceId: 1, key: 1 }` (`unique: true`)
  - `{ workspaceId: 1, status: 1, dueDate: 1 }`
  - `{ workspaceId: 1, assignedTeams: 1, status: 1 }` (multikey index for team project lookup)
  - `{ workspaceId: 1, lastActivityAt: -1 }`
- **Access Rules:** `workspace` visible to non-guest workspace members; `team` restricted to members of `assignedTeams` + `explicitMembers` + workspace admins/owners; `private` restricted to `explicitMembers` + `ownerId` + workspace admins/owners.

---

## 5. Task Management Collections

### 5.1 `Tasks`
Core work item supporting Kanban, List, Calendar, dependencies, labels, attachments, and GitHub linking.

| Field | Type | Validation / Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Auto-generated | Primary key |
| `workspaceId` | `ObjectId` | Ref `'Workspaces'`, required | Tenant boundary |
| `projectId` | `ObjectId` | Ref `'Projects'`, required | Parent project |
| `taskKey` | `String` | Required, uppercase (`PROJ-142`) | Auto-generated from `Project.key` + atomic `taskSequence` |
| `title` | `String` | Required, trim, `minlength: 2`, `maxlength: 240` | Task title |
| `description` | `String` | Optional, trim, `maxlength: 10000` | Task details |
| `status` | `String` | Enum: `['todo', 'in_progress', 'in_review', 'blocked', 'done']`, default `'todo'` | Kanban column & workflow status |
| `priority` | `String` | Enum: `['low', 'medium', 'high', 'critical']`, default `'medium'` | Urgency |
| `assignees` | `[ObjectId]` | Refs `'Users'`, default `[]` | Validated active workspace members |
| `reporterId` | `ObjectId` | Ref `'Users'`, required | Task creator |
| `dueDate` | `Date` | Optional | Drives Calendar view, reminders, and overdue checks |
| `dueDateChangeCount` | `Number` | Default `0`, min `0` | Tracks repeated deadline slips for AI Blocker Detection |
| `completedAt` | `Date` | Optional | Set when status enters `'done'`, cleared if reopened |
| `labels` | `[String]` | Trim, lowercase, max 15 labels, each `<= 32` chars | Tag filtering |
| `dependencies.blocks` | `[ObjectId]` | Refs `'Tasks'`, default `[]` | Tasks blocked by this task |
| `dependencies.blockedBy` | `[ObjectId]` | Refs `'Tasks'`, default `[]` | Tasks blocking this task (cycle-validated on write) |
| `attachments` | `[{ _id, fileName, originalName, mimeType, sizeBytes, storageKey, uploadedBy, uploadedAt }]` | Max 20 attachments/task, `sizeBytes <= 10485760` (10MB), strict MIME allowlist | Downloaded only via authorized API endpoint |
| `sourceMeetingId` | `ObjectId` | Ref `'Meetings'`, default `null` | Traceability if converted from Meeting Action Item |
| `boardOrder` | `Number` | Default `0` | Fractional/integer ordering inside Kanban column |
| `subtaskStats.total` | `Number` | Default `0` | Roll-up count from `Subtasks` |
| `subtaskStats.completed` | `Number` | Default `0` | Roll-up count from `Subtasks` |
| `createdAt`, `updatedAt` | `Date` | `timestamps: true` | — |

- **Indexes:**
  - `{ workspaceId: 1, taskKey: 1 }` (`unique: true`)
  - `{ workspaceId: 1, projectId: 1, status: 1, boardOrder: 1 }` (Kanban & List query)
  - `{ workspaceId: 1, assignees: 1, status: 1, dueDate: 1 }` (`My Tasks`, workload analytics, deadline reminders)
  - `{ workspaceId: 1, projectId: 1, dueDate: 1 }` (Calendar view range queries)
  - `{ workspaceId: 1, status: 1, updatedAt: -1 }`

---

### 5.2 `Subtasks`
Granular checklist items linked to a parent `Task`.

| Field | Type | Validation / Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Auto-generated | Primary key |
| `workspaceId` | `ObjectId` | Ref `'Workspaces'`, required | Tenant scope |
| `projectId` | `ObjectId` | Ref `'Projects'`, required | Project scope |
| `taskId` | `ObjectId` | Ref `'Tasks'`, required | Parent task |
| `title` | `String` | Required, trim, `minlength: 1`, `maxlength: 200` | Subtask text |
| `isCompleted` | `Boolean` | Default `false` | Completion state |
| `assigneeId` | `ObjectId` | Ref `'Users'`, default `null` | Optional owner |
| `order` | `Number` | Default `0` | Display order |
| `completedAt` | `Date` | Optional | Timestamp |
| `createdBy` | `ObjectId` | Ref `'Users'`, required | Creator |
| `createdAt`, `updatedAt` | `Date` | `timestamps: true` | — |

- **Indexes:** `{ workspaceId: 1, taskId: 1, order: 1 }`.

---

### 5.3 `Comments`
Threaded comments supporting tasks (and extensible to documents/meetings via `entityType`).

| Field | Type | Validation / Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Auto-generated | Primary key |
| `workspaceId` | `ObjectId` | Ref `'Workspaces'`, required | Tenant boundary |
| `entityType` | `String` | Enum: `['task', 'document', 'meeting']`, required, default `'task'` | Parent module |
| `entityId` | `ObjectId` | Required | Target record `_id` |
| `projectId` | `ObjectId` | Ref `'Projects'`, default `null` | Facilitates Socket.IO project room routing |
| `authorId` | `ObjectId` | Ref `'Users'`, required | Comment author |
| `body` | `String` | Required, trim, `minlength: 1`, `maxlength: 5000` | Plain text / safe Markdown |
| `mentions` | `[ObjectId]` | Refs `'Users'`, default `[]` | Triggers mention notifications |
| `parentCommentId` | `ObjectId` | Ref `'Comments'`, default `null` | Optional single-level threading |
| `isEdited` | `Boolean` | Default `false` | Edit indicator |
| `editedAt` | `Date` | Optional | Last edit timestamp |
| `createdAt`, `updatedAt` | `Date` | `timestamps: true` | — |

- **Indexes:** `{ workspaceId: 1, entityType: 1, entityId: 1, createdAt: 1 }`.
- **Ownership:** Editable/deletable by `authorId` or workspace `owner`/`admin` (or `team_lead` within project).

---

## 6. Meeting & Document Management Collections

### 6.1 `Meetings`
Stores meeting schedules, agendas, participants, and structured action items.

| Field | Type | Validation / Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Auto-generated | Primary key |
| `workspaceId` | `ObjectId` | Ref `'Workspaces'`, required | Tenant scope |
| `projectId` | `ObjectId` | Ref `'Projects'`, default `null` | Optional project linkage |
| `teamId` | `ObjectId` | Ref `'Teams'`, default `null` | Optional team linkage |
| `title` | `String` | Required, trim, `minlength: 2`, `maxlength: 200` | Meeting subject |
| `description` | `String` | Optional, trim, `maxlength: 2000` | Context |
| `scheduledAt` | `Date` | Required | Start timestamp |
| `durationMinutes` | `Number` | Required, min `5`, max `480`, default `30` | Duration |
| `meetingUrl` | `String` | Optional, validated `https://` or `http://` URL | External conference link |
| `organizerId` | `ObjectId` | Ref `'Users'`, required | Creator/host |
| `status` | `String` | Enum: `['scheduled', 'in_progress', 'completed', 'cancelled']`, default `'scheduled'` | Meeting lifecycle |
| `agenda` | `[{ _id, topic, durationMinutes, ownerId, isCompleted }]` | Topic `maxlength: 240` | Ordered agenda items |
| `participants` | `[{ userId, rsvpStatus: ['invited','accepted','declined'], attended: Boolean }]` | Unique per `userId` | Participant roster |
| `actionItems` | `[{ _id, title, assigneeId, dueDate, status: ['open','converted','done'], linkedTaskId }]` | `linkedTaskId` ref `'Tasks'` | Convertible to tracked Tasks |
| `aiSummaryStatus` | `String` | Enum: `['none', 'generated', 'failed']`, default `'none'` | Tracks AI summarization state |
| `reminderSentAt` | `Date` | Optional | Deduplicates scheduled reminders |
| `createdAt`, `updatedAt` | `Date` | `timestamps: true` | — |

- **Indexes:**
  - `{ workspaceId: 1, scheduledAt: 1, status: 1 }` (upcoming meetings & reminders)
  - `{ workspaceId: 1, 'participants.userId': 1, scheduledAt: -1 }`
  - `{ workspaceId: 1, projectId: 1, scheduledAt: -1 }`
  - `{ workspaceId: 1, teamId: 1, scheduledAt: -1 }`

---

### 6.2 `MeetingNotes`
Separates bulky notes and transcripts from `Meetings` to keep calendar/history queries fast.

| Field | Type | Validation / Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Auto-generated | Primary key |
| `workspaceId` | `ObjectId` | Ref `'Workspaces'`, required | Tenant scope |
| `meetingId` | `ObjectId` | Ref `'Meetings'`, required, unique per workspace | 1:1 meeting notes record |
| `content` | `String` | Default `''`, `maxlength: 100000` | Collaborative Markdown notes |
| `transcript` | `String` | Default `''`, `maxlength: 250000` | Optional pasted meeting transcript |
| `summary` | `String` | Default `''`, `maxlength: 20000` | Human or AI-generated summary |
| `contributors` | `[ObjectId]` | Refs `'Users'`, default `[]` | Editors |
| `lastEditedBy` | `ObjectId` | Ref `'Users'`, default `null` | Last modifier |
| `createdAt`, `updatedAt` | `Date` | `timestamps: true` | — |

- **Indexes:** `{ workspaceId: 1, meetingId: 1 }` (`unique: true`).

---

### 6.3 `Folders`
Hierarchical folder organization for Documents with inheritance-ready permission scoping.

| Field | Type | Validation / Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Auto-generated | Primary key |
| `workspaceId` | `ObjectId` | Ref `'Workspaces'`, required | Tenant scope |
| `name` | `String` | Required, trim, `minlength: 1`, `maxlength: 120` | Folder title |
| `parentFolderId` | `ObjectId` | Ref `'Folders'`, default `null` | Root if `null`; validated non-cyclic |
| `ancestors` | `[ObjectId]` | Refs `'Folders'`, default `[]` | Materialized ancestor chain for fast subtree checks |
| `projectId` | `ObjectId` | Ref `'Projects'`, default `null` | Optional project linkage |
| `teamId` | `ObjectId` | Ref `'Teams'`, default `null` | Optional team linkage |
| `ownerId` | `ObjectId` | Ref `'Users'`, required | Folder creator |
| `permissions.scope` | `String` | Enum: `['private', 'team', 'workspace', 'custom']`, default `'workspace'` | Visibility mode |
| `permissions.acl` | `[{ subjectType: ['user','team'], subjectId: ObjectId, access: ['view','comment','edit','manage'] }]` | Default `[]` | Explicit grants |
| `createdAt`, `updatedAt` | `Date` | `timestamps: true` | — |

- **Indexes:**
  - `{ workspaceId: 1, parentFolderId: 1, name: 1 }` (`unique: true`)
  - `{ workspaceId: 1, ancestors: 1 }`
  - `{ workspaceId: 1, projectId: 1 }`

---

### 6.4 `Documents`
Workspace/team/project knowledge documents with fine-grained ACLs and full-text search support.

| Field | Type | Validation / Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Auto-generated | Primary key |
| `workspaceId` | `ObjectId` | Ref `'Workspaces'`, required | Tenant scope |
| `folderId` | `ObjectId` | Ref `'Folders'`, default `null` | Containing folder (`null` = root) |
| `projectId` | `ObjectId` | Ref `'Projects'`, default `null` | Optional project association |
| `teamId` | `ObjectId` | Ref `'Teams'`, default `null` | Optional team association |
| `title` | `String` | Required, trim, `minlength: 1`, `maxlength: 200` | Document title |
| `content` | `String` | Default `''`, `maxlength: 500000` | Structured Markdown content |
| `tags` | `[String]` | Trim, lowercase, max 15 tags | Search metadata |
| `ownerId` | `ObjectId` | Ref `'Users'`, required | Primary owner |
| `lastEditedBy` | `ObjectId` | Ref `'Users'`, required | Latest editor |
| `currentVersion` | `Number` | Default `1`, min `1` | Incremented on snapshot |
| `permissions.scope` | `String` | Enum: `['private', 'team', 'workspace', 'custom']`, default `'team'` | Controls visibility & AI Doc Intelligence access |
| `permissions.acl` | `[{ subjectType: ['user','team'], subjectId: ObjectId, access: ['view','comment','edit','manage'] }]` | Default `[]` | Granular sharing overrides |
| `isArchived` | `Boolean` | Default `false` | Soft archive |
| `createdAt`, `updatedAt` | `Date` | `timestamps: true` | — |

- **Indexes:**
  - `{ workspaceId: 1, folderId: 1, isArchived: 1, updatedAt: -1 }`
  - `{ workspaceId: 1, projectId: 1, isArchived: 1 }`
  - `{ workspaceId: 1, 'permissions.scope': 1 }`
  - `{ workspaceId: 1, 'permissions.acl.subjectId': 1 }`
  - Text index `{ title: 'text', content: 'text', tags: 'text' }` (queries MUST always filter `workspaceId` AND caller ACL rules post/pre-match!)

---

### 6.5 `DocumentVersions` *(Supporting Version History Collection)*
Immutable point-in-time snapshots for document version history and rollback (`FEAT-DOC-04`).

| Field | Type | Validation / Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Auto-generated | Primary key |
| `workspaceId` | `ObjectId` | Ref `'Workspaces'`, required | Tenant scope |
| `documentId` | `ObjectId` | Ref `'Documents'`, required | Parent document |
| `versionNumber` | `Number` | Required, min `1` | Monotonic version sequence |
| `titleSnapshot` | `String` | Required | Historical title |
| `contentSnapshot` | `String` | Required | Historical body |
| `editedBy` | `ObjectId` | Ref `'Users'`, required | Author of revision |
| `changeSummary` | `String` | Optional, `maxlength: 300` | Revision note (e.g., `"Restored from v3"`) |
| `createdAt` | `Date` | Default `Date.now` | Immutable creation timestamp |

- **Indexes:** `{ workspaceId: 1, documentId: 1, versionNumber: -1 }` (`unique: true`).

---

## 7. GitHub Integration & Code Activity Collections

### 7.1 `Integrations`
Stores third-party integration credentials (encrypted) and linked repository configurations per workspace.

| Field | Type | Validation / Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Auto-generated | Primary key |
| `workspaceId` | `ObjectId` | Ref `'Workspaces'`, required | Tenant boundary |
| `provider` | `String` | Enum: `['github']`, required | Extensible to other VCS later |
| `connectedBy` | `ObjectId` | Ref `'Users'`, required | Admin who connected OAuth |
| `externalAccountId` | `String` | Required | GitHub user/org ID |
| `externalUsername` | `String` | Required | GitHub handle |
| `accessTokenEncrypted` | `String` | Required, `select: false` | AES-256-GCM ciphertext (`iv:tag:data`) |
| `scopes` | `[String]` | Default `[]` | Granted OAuth scopes |
| `webhookSecretHash` | `String` | Optional, `select: false` | Verification secret / encrypted secret for HMAC |
| `webhookSecretEncrypted` | `String` | Optional, `select: false` | AES-256-GCM encrypted webhook secret used for `X-Hub-Signature-256` verification |
| `status` | `String` | Enum: `['active', 'revoked', 'error', 'disconnected']`, default `'active'` | Surfaces revoked permissions cleanly |
| `lastError` | `String` | Optional, `maxlength: 500` | Diagnostic error message |
| `lastSyncedAt` | `Date` | Optional | Latest sync timestamp |
| `linkedRepositories` | `[{ repoId: String, fullName: String, defaultBranch: String, projectId: ObjectId, webhookConfigured: Boolean, lastRepoSyncAt: Date }]` | `projectId` ref `'Projects'` | Maps GitHub repos to Projects |
| `createdAt`, `updatedAt` | `Date` | `timestamps: true` | — |

- **Indexes:**
  - `{ workspaceId: 1, provider: 1 }` (`unique: true`)
  - `{ 'linkedRepositories.fullName': 1 }` (webhook routing lookup)

---

### 7.2 `CodeActivities` *(Supporting GitHub Sync Collection)*
Normalized commits, pull requests, and branch events synchronized from connected GitHub repositories.

| Field | Type | Validation / Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Auto-generated | Primary key |
| `workspaceId` | `ObjectId` | Ref `'Workspaces'`, required | Tenant scope |
| `integrationId` | `ObjectId` | Ref `'Integrations'`, required | Parent integration |
| `projectId` | `ObjectId` | Ref `'Projects'`, required | Linked project |
| `repoFullName` | `String` | Required | e.g., `org/checkout-service` |
| `activityType` | `String` | Enum: `['commit', 'pull_request', 'branch']`, required | Event category |
| `externalId` | `String` | Required | Commit SHA, PR number/ID, or branch ref |
| `webhookDeliveryId` | `String` | Optional | `X-GitHub-Delivery` UUID for deduplication |
| `title` | `String` | Required, `maxlength: 500` | Commit message headline / PR title / branch name |
| `url` | `String` | Required | GitHub URL |
| `authorUsername` | `String` | Required | GitHub author login |
| `branchName` | `String` | Optional | Branch reference |
| `prState` | `String` | Enum: `['open', 'closed', 'merged', null]`, default `null` | PR status |
| `prNumber` | `Number` | Optional | Pull request number |
| `linkedTaskIds` | `[ObjectId]` | Refs `'Tasks'`, default `[]` | Auto-linked via task key or manual UI link |
| `occurredAt` | `Date` | Required | Author/event timestamp |
| `createdAt`, `updatedAt` | `Date` | `timestamps: true` | — |

- **Indexes:**
  - `{ workspaceId: 1, projectId: 1, activityType: 1, occurredAt: -1 }`
  - `{ workspaceId: 1, repoFullName: 1, activityType: 1, externalId: 1 }` (`unique: true`)
  - `{ workspaceId: 1, linkedTaskIds: 1, occurredAt: -1 }`
  - `{ webhookDeliveryId: 1 }` (`sparse: true`)

---

## 8. Notifications, AI Intelligence & Logging Collections

### 8.1 `Notifications`
Real-time and persistent user notifications scoped by workspace.

| Field | Type | Validation / Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Auto-generated | Primary key |
| `workspaceId` | `ObjectId` | Ref `'Workspaces'`, required | Tenant scope |
| `recipientId` | `ObjectId` | Ref `'Users'`, required | Target user |
| `actorId` | `ObjectId` | Ref `'Users'`, default `null` | Triggering user (`null` if system/deadline reminder) |
| `type` | `String` | Enum: `['task_assigned', 'task_updated', 'comment_mention', 'deadline_reminder', 'project_updated', 'meeting_invite', 'meeting_reminder', 'team_invite', 'ai_recommendation', 'integration_alert']`, required | Category matching user preferences |
| `title` | `String` | Required, `maxlength: 200` | Notification headline |
| `message` | `String` | Required, `maxlength: 500` | Body summary |
| `entityType` | `String` | Enum: `['task', 'project', 'meeting', 'document', 'team', 'workspace', 'ai_recommendation', 'integration']`, required | Navigation target |
| `entityId` | `ObjectId` | Required | Target record `_id` |
| `isRead` | `Boolean` | Default `false` | Read status |
| `readAt` | `Date` | Optional | Read timestamp |
| `createdAt`, `updatedAt` | `Date` | `timestamps: true` | — |

- **Indexes:**
  - `{ workspaceId: 1, recipientId: 1, isRead: 1, createdAt: -1 }` (unread badge & paginated center)
  - `{ createdAt: 1 }` (optional retention policy index e.g. 180 days if configured)

---

### 8.2 `AIInsights`
Persists generated AI analyses (Workspace Q&A summaries, Project Health reports, Blocker scans, Risk scans, Meeting summaries, Document summaries).

| Field | Type | Validation / Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Auto-generated | Primary key |
| `workspaceId` | `ObjectId` | Ref `'Workspaces'`, required | Tenant boundary |
| `insightType` | `String` | Enum: `['workspace_assistant', 'project_health', 'blocker_detection', 'risk_detection', 'meeting_summary', 'document_intelligence']`, required | AI service origin |
| `scopeType` | `String` | Enum: `['workspace', 'team', 'project', 'meeting', 'document']`, required | Target scope |
| `scopeId` | `ObjectId` | Required | `workspaceId`, `teamId`, `projectId`, `meetingId`, or `documentId` |
| `requestedBy` | `ObjectId` | Ref `'Users'`, required | Enforces permission-scoped visibility |
| `healthStatus` | `String` | Enum: `['healthy', 'at_risk', 'critical', 'informational']`, default `'informational'` | Structured classification |
| `summary` | `String` | Required, `maxlength: 15000` | Human-readable narrative |
| `findings` | `[{ category: String, severity: ['low','medium','high','critical'], title: String, explanation: String, entityType: String, entityId: ObjectId }]` | Default `[]` | Verified structured findings |
| `metricsSnapshot` | `Object` | Default `{}` | Deterministic metrics backing the analysis (real DB counts) |
| `providerMeta` | `{ provider: String, model: String, promptTokens: Number, completionTokens: Number, isFallback: Boolean }` | — | Audit & fallback indicator |
| `createdAt`, `updatedAt` | `Date` | `timestamps: true` | — |

- **Indexes:**
  - `{ workspaceId: 1, insightType: 1, scopeId: 1, createdAt: -1 }`
  - `{ workspaceId: 1, requestedBy: 1, createdAt: -1 }`

---

### 8.3 `AIRecommendations`
Actionable AI proposals strictly gated behind human approval before mutating application state.

| Field | Type | Validation / Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Auto-generated | Primary key |
| `workspaceId` | `ObjectId` | Ref `'Workspaces'`, required | Tenant scope |
| `insightId` | `ObjectId` | Ref `'AIInsights'`, default `null` | Originating analysis |
| `requestedBy` | `ObjectId` | Ref `'Users'`, required | User who triggered analysis |
| `actionType` | `String` | Enum: `['create_task', 'update_task_priority', 'reassign_task', 'update_task_due_date', 'flag_project_at_risk', 'archive_inactive_project']`, required | Allowed deterministic actions |
| `title` | `String` | Required, `maxlength: 200` | Human-readable proposal title |
| `rationale` | `String` | Required, `maxlength: 2000` | AI justification referencing real records |
| `targetEntityType` | `String` | Enum: `['project', 'task', 'meeting']`, required | Target entity |
| `targetEntityId` | `ObjectId` | Required | Target record `_id` (e.g., `projectId` for `create_task`, `taskId` for priority change) |
| `proposedPayload` | `Object` | Required | Validated structured parameters for deterministic domain execution |
| `status` | `String` | Enum: `['pending', 'approved', 'rejected', 'executed', 'failed', 'expired']`, default `'pending'` | Approval state machine |
| `reviewedBy` | `ObjectId` | Ref `'Users'`, default `null` | Approver/rejecter (`must hold write access`) |
| `reviewedAt` | `Date` | Optional | Decision timestamp |
| `reviewComment` | `String` | Optional, `maxlength: 500` | Rejection reason or note |
| `executedEntityId` | `ObjectId` | Optional | Created/updated record `_id` |
| `executionError` | `String` | Optional | Failure message if execution threw error |
| `expiresAt` | `Date` | Optional | Auto-expiry for stale proposals |
| `createdAt`, `updatedAt` | `Date` | `timestamps: true` | — |

- **Indexes:**
  - `{ workspaceId: 1, status: 1, createdAt: -1 }`
  - `{ workspaceId: 1, targetEntityType: 1, targetEntityId: 1, status: 1 }`

---

### 8.4 `AIUsageLogs` *(Supporting Token Quota Collection)*
Tracks daily/hourly AI request and token usage per workspace and user (`NFR` token controls).

| Field | Type | Validation / Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Auto-generated | Primary key |
| `workspaceId` | `ObjectId` | Ref `'Workspaces'`, required | Tenant scope |
| `userId` | `ObjectId` | Ref `'Users'`, required | Caller |
| `dateKey` | `String` | Required (`YYYY-MM-DD`) | Daily bucket key |
| `requestCount` | `Number` | Default `0`, min `0` | Requests today |
| `totalTokens` | `Number` | Default `0`, min `0` | Consumed tokens today |
| `createdAt`, `updatedAt` | `Date` | `timestamps: true` | — |

- **Indexes:** `{ workspaceId: 1, dateKey: 1, userId: 1 }` (`unique: true`).

---

### 8.5 `ActivityLogs`
Operational collaboration timeline displayed on Dashboard, Teams, Projects, and Tasks.

| Field | Type | Validation / Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Auto-generated | Primary key |
| `workspaceId` | `ObjectId` | Ref `'Workspaces'`, required | Tenant scope |
| `actorId` | `ObjectId` | Ref `'Users'`, default `null` | Acting user (`null` for webhook/system) |
| `teamId` | `ObjectId` | Ref `'Teams'`, default `null` | Optional team filter |
| `projectId` | `ObjectId` | Ref `'Projects'`, default `null` | Optional project filter |
| `entityType` | `String` | Enum: `['workspace', 'team', 'project', 'task', 'comment', 'meeting', 'document', 'folder', 'github']`, required | Module origin |
| `entityId` | `ObjectId` | Required | Target record `_id` |
| `action` | `String` | Required, `maxlength: 80` | e.g., `'task.status_changed'`, `'meeting.action_converted'`, `'github.pr_merged'` |
| `summary` | `String` | Required, `maxlength: 300` | Human-readable event line |
| `metadata` | `Object` | Default `{}` | Small structured context (`from`, `to`, `taskKey`) |
| `createdAt` | `Date` | Default `Date.now` | Immutable timestamp |

- **Indexes:**
  - `{ workspaceId: 1, createdAt: -1 }` (workspace dashboard activity stream)
  - `{ workspaceId: 1, projectId: 1, createdAt: -1 }` (project timeline)
  - `{ workspaceId: 1, teamId: 1, createdAt: -1 }` (team activity overview)

---

### 8.6 `AuditLogs`
Append-only, high-integrity security, governance, and AI accountability log visible only to Workspace `owner` and `admin`.

| Field | Type | Validation / Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Auto-generated | Primary key |
| `workspaceId` | `ObjectId` | Ref `'Workspaces'`, default `null` | `null` only for global auth events (`login_failed`, `password_reset`) |
| `actorId` | `ObjectId` | Ref `'Users'`, default `null` | Initiating user |
| `category` | `String` | Enum: `['auth', 'rbac', 'workspace', 'integration', 'document_acl', 'ai_query', 'ai_recommendation']`, required | Compliance classification |
| `action` | `String` | Required, `maxlength: 100` | e.g., `'member.role_updated'`, `'ai_recommendation.approved'`, `'github.webhook_rejected'` |
| `outcome` | `String` | Enum: `['success', 'denied', 'failure']`, required | Execution status |
| `targetType` | `String` | Optional, `maxlength: 60` | Affected entity type |
| `targetId` | `ObjectId` | Optional | Affected entity `_id` |
| `details` | `Object` | Default `{}` | Redacted before/after diffs (zero passwords/tokens allowed) |
| `ipAddress` | `String` | Optional | Client request IP |
| `requestId` | `String` | Optional | Correlates with server logs |
| `createdAt` | `Date` | Default `Date.now` | Immutable timestamp |

- **Indexes:**
  - `{ workspaceId: 1, createdAt: -1 }`
  - `{ workspaceId: 1, category: 1, createdAt: -1 }`
  - `{ actorId: 1, createdAt: -1 }`
- **Immutability Rule:** No update or delete endpoints exist for `AuditLogs` in the application API.

---

## 9. Referential Integrity, Cascade & Ownership Matrix

| Event | Cascading / Cleanup Behavior |
| :--- | :--- |
| **User removed from Workspace** | Mark/delete `WorkspaceMember`; delete their `TeamMembers` in that `workspaceId`; pull `userId` from `Project.explicitMembers`, `Task.assignees`, `Document.permissions.acl`, `Folder.permissions.acl`; revoke workspace-scoped Socket rooms; write `AuditLog`. |
| **Team deleted / archived** | Archiving preserves `TeamMembers` and project history; hard deletion (only if no active dependencies or admin override) removes `TeamMembers`, pulls `teamId` from `Project.assignedTeams`, and updates `Document`/`Folder` team ACL references. |
| **Project deleted / archived** | Prefer soft archival (`status: 'archived'`); if hard deleted by owner/admin, cascades deletion of `Tasks`, `Subtasks`, `Comments`, `CodeActivities`, and unlinks `Meetings.projectId` / `Documents.projectId`. |
| **Task deleted** | Deletes child `Subtasks`, `Comments` (`entityType: 'task'`), pulls task `_id` from peer `Tasks.dependencies.*` and `CodeActivities.linkedTaskIds`, clears `Meetings.actionItems[].linkedTaskId`, and recalculates parent `Project.progressStats`. |
| **Document deleted** | Deletes `DocumentVersions` and `Comments` (`entityType: 'document'`). |
| **Integration disconnected** | Deletes/clears encrypted tokens (`status: 'disconnected'`), preserves historical `CodeActivities` for project audit trail unless explicitly purged, and logs `AuditLog`. |
