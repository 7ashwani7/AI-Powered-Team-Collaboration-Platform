# User Personas, Roles & Access Control Specification

**Document Version:** 1.0  
**Phase:** 01 — Requirements and Product Planning  

---

## 1. User Personas

To address an organization running ~500 teams inside a unified workspace, the platform serves five primary user personas:

### Persona 1: Workspace Administrator ("Elena — VP of Engineering Operations")
- **Profile:** Manages governance, security, onboarding, and operational standards across hundreds of teams.
- **Goals:** Provision workspaces, configure organization-wide settings, manage roles, enforce access boundaries, monitor AI token consumption and audit logs, and connect organization-level GitHub accounts.
- **Pain Points:** Shadow IT, unverified permissions, lack of auditability over automated changes, and inconsistent workflows across departments.
- **Primary Modules:** Workspace Settings, Member Directory, Team Management, Integrations, Audit Logs, AI Governance.

### Persona 2: Cross-Team / Department Lead ("Marcus — Director of Platform Delivery")
- **Profile:** Oversees 10–30 engineering and product teams delivering interdependent initiatives.
- **Goals:** Spot cross-team blockers early, monitor project health across initiatives, balance workload across teams, and approve/reject AI-recommended priority or assignment adjustments.
- **Pain Points:** Manually chasing status updates across Slack/docs/Jira, late discovery of overloaded contributors, and unreliable manually curated slide decks.
- **Primary Modules:** Dashboard, Projects, Analytics, AI Project Health, AI Risk & Blocker Detection, Recommendations Queue.

### Persona 3: Team Lead / Engineering Manager ("Priya — Team Lead, Checkout Core")
- **Profile:** Leads an individual squad of 6–12 contributors inside the unified workspace.
- **Goals:** Run focused weekly planning and retrospective meetings, turn meeting decisions into tracked tasks, monitor sprint Kanban boards, review linked GitHub PRs, and keep team documentation organized.
- **Pain Points:** Action items disappearing after meetings, hidden dependency chains blocking tickets, and fragmented document permissions.
- **Primary Modules:** Team Overview, Projects, Task Board/List/Calendar, Meetings & Action Items, Documents, GitHub Activity, AI Meeting Intelligence.

### Persona 4: Individual Contributor ("David — Senior Full-Stack Engineer")
- **Profile:** Builds features, resolves bugs, reviews pull requests, and authors technical specs.
- **Goals:** See assigned tasks and upcoming deadlines immediately upon login, move tasks smoothly across statuses, link commits/PRs automatically, collaborate in docs with version safety, and query the AI assistant about authorized specs or tasks.
- **Pain Points:** Notification noise, unclear task dependencies, searching across dozens of folders for architecture notes.
- **Primary Modules:** My Tasks (Kanban/List/Calendar), Notifications, Documents, Code Activity, AI Workspace & Document Assistant.

### Persona 5: Stakeholder / Observer ("Nadia — Compliance & Product Observer")
- **Profile:** Product stakeholder, executive sponsor, or internal auditor needing visibility without editing privileges.
- **Goals:** Review real-time project progress, deadline performance analytics, shared specifications, and historical meeting outcomes.
- **Pain Points:** Needing someone else to export PDFs or take screenshots because tools lack safe read-only views.
- **Primary Modules:** Analytics, Shared Documents (read-only), Assigned Project Overviews, Meeting History.

---

## 2. Role Hierarchy & Layered Authorization Model

Access control is enforced at **four orthogonal layers** on every REST request, Socket.IO subscription, and AI context query. Passing Layer 1 never bypasses Layer 2, 3, or 4.

### Layer 1: Account Identity & Session State
- Authenticated via verified JWT (`userId`, `sessionId`, `tokenVersion`).
- Enforces `emailVerified === true` (for sensitive/workspace actions) and `accountStatus === 'active'`.

### Layer 2: Workspace-Level Roles (`WorkspaceMembers.role`)
Every action inside a workspace requires an active `WorkspaceMember` record tying `userId` to `workspaceId`.

| Role | Identifier | Capabilities Summary |
| :--- | :--- | :--- |
| **Workspace Owner** | `owner` | Full administrative authority over the workspace: transfer ownership, delete workspace, manage all members/roles, manage billing/global settings, configure AI & GitHub integrations, inspect all audit logs, override team/project governance. |
| **Workspace Admin** | `admin` | Manage workspace settings, invite/remove members, assign `admin` / `member` / `guest` roles (cannot modify `owner`), create/manage any team, view audit logs, configure workspace integrations and AI rules. |
| **Workspace Member** | `member` | Standard collaborator: view workspace member/team directories (paginated), create teams (if allowed by workspace settings), participate in teams/projects where assigned, create/edit owned or shared documents, use AI features within authorized scope. |
| **Workspace Guest** | `guest` | Strictly scoped collaborator (e.g., contractor/external partner): can access **only** explicitly assigned teams, projects, meetings, or explicitly shared documents; cannot browse the workspace-wide directory of ~500 teams or view workspace-wide analytics. |

### Layer 3: Team-Level Roles (`TeamMembers.role`)
Within each of the ~500 teams in a workspace, users hold team-specific roles:

| Role | Identifier | Capabilities Summary |
| :--- | :--- | :--- |
| **Team Lead** | `team_lead` | Edit team profile, add/remove team members, assign team roles, create/archive team projects, manage all team tasks, schedule team meetings, link GitHub repos to team projects, approve/reject AI recommendations affecting team resources. |
| **Team Member** | `team_member` | View team overview/activity, create/update/comment on tasks in team projects, link commits/PRs, participate in team meetings, edit team-shared documents (subject to Document ACL). |
| **Team Observer** | `team_observer` | Read-only access to team overview, team projects, tasks, meetings, and team activity feeds. Cannot create, edit, delete, or approve AI actions. |

### Layer 4: Resource-Level Permissions (Documents, Folders, Projects)
- **Project Visibility (`Project.visibility`):**
  - `workspace`: Visible to non-guest workspace members; writable by assigned team leads/members and workspace admins/owners.
  - `team`: Visible only to members of `assignedTeams` (plus explicit project collaborators and workspace admins/owners).
  - `private`: Visible only to explicitly listed project members and workspace owners/admins (for audit/compliance).
- **Document & Folder Permissions (`Document.permissions` / `Folder.permissions`):**
  - Scope modes: `private` (owner + explicit grants), `team` (assigned team members), `workspace` (all non-guest workspace members), or `custom` (explicit user/team ACL entries).
  - Access levels: `view` (read + AI Document Q&A), `comment` (read + annotate), `edit` (read + write + create versions), `manage` (edit + change sharing ACLs + delete).

---

## 3. Comprehensive Permission Matrix

Legend: `Y` = Allowed | `S` = Scoped (own/assigned/authorized resources only) | `N` = Denied

| Module / Action | Workspace Owner | Workspace Admin | Workspace Member | Workspace Guest |
| :--- | :---: | :---: | :---: | :---: |
| **Workspace Settings & Deletion** | Y (Full) | Y (No Delete/Transfer) | N | N |
| **Invite / Remove Members & Assign Workspace Roles** | Y | Y (Except Owner) | N | N |
| **Switch Between Authorized Workspaces** | Y | Y | Y | Y |
| **Browse Full Workspace Team Directory (~500 Teams)** | Y | Y | Y | N |
| **Create New Team** | Y | Y | S (Configurable) | N |
| **Manage Team Members & Team Roles** | Y | Y | S (`team_lead`) | N |
| **Create / Update / Archive Projects** | Y | Y | S (`team_lead` / `team_member`) | N |
| **View Projects & Activity Timelines** | Y | Y | S (Visibility rules) | S (Explicit only) |
| **Create / Edit / Delete Tasks & Subtasks** | Y | Y | S (`team_lead` / `team_member`) | S (If granted edit) |
| **Move Kanban / Update Task Status** | Y | Y | S (Project write access) | S (If granted edit) |
| **Schedule Meetings & Manage Participants** | Y | Y | S (Team/Project access) | N |
| **View Meetings, Notes & Summaries** | Y | Y | S (Participant/Team) | S (Participant only) |
| **Create / Edit Folders & Documents** | Y | Y | S (Folder/Doc ACL) | S (Explicit `edit` ACL) |
| **Manage Document Sharing & ACLs** | Y | Y | S (Owner / `manage` ACL) | N |
| **Connect GitHub OAuth / Manage Webhooks** | Y | Y | S (`team_lead` for repo link) | N |
| **View Linked Code Activity (Commits/PRs/Branches)** | Y | Y | S (Project read access) | S (Assigned project) |
| **Configure Notification Preferences** | Y | Y | Y | Y |
| **View Workspace-Wide Analytics** | Y | Y | N (Team/Project analytics only) | N |
| **View Team / Project Analytics** | Y | Y | S (Authorized teams/projects) | S (Assigned project) |
| **Query AI Assistant / Project Health / Risks / Docs** | Y | Y | S (Authorized context only) | S (Assigned context only) |
| **Approve / Reject Consequential AI Recommendations** | Y | Y | S (Write perm on target) | N |
| **View Security & AI Audit Logs** | Y | Y | N | N |

---

## 4. AI Permission & Governance Rules

1. **Zero Privilege Escalation:** Every AI pipeline (`Workspace Assistant`, `Project Health`, `Blocker Detection`, `Risk Detection`, `Meeting Intelligence`, `Document Intelligence`, `Recommendations`) executes a mandatory `contextFilter` keyed on `(userId, workspaceId, role, teamIds, explicitResourceIds)` **before** assembling any LLM prompt.
2. **Document Isolation:** AI Document Intelligence must never index, summarize, or quote content from a `private` or `custom`-ACL document unless the requesting user holds at least `view` permission on that document.
3. **Human Approval Gate:**
   - Read-only AI operations (summaries, Q&A answers, diagnostic explanations) execute immediately and log metadata to `AIInsights` / `AuditLogs`.
   - Mutating AI recommendations (creating tasks from meeting action items, reassigning overloaded tasks, shifting priorities/deadlines, archiving dormant projects) are persisted as `AIRecommendation` records with `status: 'pending'`.
   - Execution occurs **only** when an authorized user with write access to the target resource clicks **Approve**, triggering deterministic backend validation, state mutation, and an immutable `AuditLog` entry recording both the AI origin and the approving `userId`.
4. **Cross-Tenant Hard Wall:** A user token valid for Workspace A cannot query Workspace B records directly or via AI natural-language queries; `workspaceId` is derived from verified route/header context and checked against `WorkspaceMembers` on every request.
