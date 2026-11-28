# System Architecture Diagrams

**Document Version:** 1.0  
**Phase:** 02 — System Architecture  

---

## 1. High-Level System Architecture & Trust Boundaries

```mermaid
flowchart TB
    subgraph ClientTier["Client Tier - Browser React + Vite + Tailwind JS/JSX"]
        UI["Enterprise UI Modules: Dashboard, ~500 Teams, Projects, Tasks, Meetings, Docs, Analytics, AI Drawer"]
        Contexts["State Contexts: Theme, Auth, Workspace, Socket, Notification"]
        ApiClient["REST ApiClient + Socket.IO Client"]
        UI --> Contexts --> ApiClient
    end

    subgraph EdgeTier["Security & Edge Boundary"]
        TLS["HTTPS / Reverse Proxy"]
        ExpressSec["Helmet, Strict CORS, Rate Limiters, Raw Webhook Buffer, Sanitizer"]
        TLS --> ExpressSec
    end

    subgraph BackendTier["Application Tier - Node.js + Express Modular Monolith"]
        AuthMW["JWT Auth + Verified Email + Session Check"]
        TenantMW["Workspace Context & RBAC / Resource ACL Middleware"]
        Controllers["REST Controllers + Zod Validators"]
        Services["Domain Services: Workspace, Team, Project, Task, Meeting, Doc, Analytics, Notification"]
        AIService["Modular AI Service Layer: Context Retriever, Prompt Isolation, Guardrails, Approval Gate"]
        Integrations["Integration Adapters: GitHub OAuth/Webhooks, Email, Storage"]
        SocketSrv["Socket.IO Server - Scoped Rooms: user, workspace, project"]

        ExpressSec --> AuthMW --> TenantMW --> Controllers --> Services
        Services --> AIService
        Services --> Integrations
        Services --> SocketSrv
    end

    subgraph DataAndExternal["Data & External Services"]
        MongoDB[("MongoDB Cluster - Indexed by workspaceId")]
        FileStore[("Attachment Storage - Isolated Disk / Object Store")]
        LLM["Configurable LLM APIs: OpenAI / Gemini / Anthropic"]
        GitHubAPI["GitHub OAuth & REST / Webhooks"]
        SMTP["SMTP / Email Service"]
    end

    ApiClient -- "REST /api/v1 + JWT + X-Workspace-Id" --> TLS
    ApiClient <-- "WSS Socket.IO Events" --> TLS
    Services --> MongoDB
    AIService --> MongoDB
    AIService -- "Server-Only API Keys" --> LLM
    Integrations -- "Encrypted OAuth + HMAC" --> GitHubAPI
    Integrations --> FileStore
    Integrations --> SMTP
```

---

## 2. Request, Tenant Isolation & RBAC Lifecycle

```mermaid
sequenceDiagram
    actor User
    participant FE as React ApiClient
    participant Sec as Security & Sanitizer MW
    participant Auth as authenticateJWT
    participant WS as requireWorkspaceContext
    participant Svc as Domain Service + ACL
    participant DB as MongoDB

    User->>FE: Trigger action - e.g. edit Document / update Task
    FE->>Sec: HTTP Request + Bearer JWT + X-Workspace-Id
    Sec->>Sec: Check rate limit, strip $/. keys, validate body schema
    Sec->>Auth: Forward request
    Auth->>DB: Verify JWT & active Session
    alt Invalid or expired token
        Auth-->>FE: 401 Unauthorized - triggers single-flight refresh or logout
    else Valid session
        Auth->>WS: Attach req.user
        WS->>DB: Query WorkspaceMember for userId + workspaceId
        alt Not a workspace member
            WS-->>FE: 403 Forbidden - Cross-tenant blocked
        else Valid member
            WS->>Svc: Attach req.workspace & workspaceRole
            Svc->>DB: Query target entity scoped by workspaceId & Team/Doc ACL
            alt Lacks write permission
                Svc-->>FE: 403 Forbidden
            else Authorized
                Svc->>DB: Persist change + write ActivityLog / AuditLog
                Svc-->>FE: 200 OK - standardized JSON envelope
            end
        end
    end
```

---

## 3. Real-Time Socket.IO & Notification Pipeline

```mermaid
sequenceDiagram
    actor Assignee as Assigned Member
    actor Lead as Team Lead
    participant FE_Lead as Lead Browser
    participant API as Express Task Service
    participant DB as MongoDB
    participant IO as Socket.IO Server
    participant FE_User as Assignee Browser

    Lead->>FE_Lead: Assign Task #PROJ-42 to Assignee
    FE_Lead->>API: PATCH /api/v1/tasks/:id
    API->>DB: Update Task + Create Notification + ActivityLog
    API->>IO: Emit task:updated to room project:{projectId}
    API->>IO: Emit notification:new to room user:{assigneeId}
    API-->>FE_Lead: 200 OK
    IO-->>FE_Lead: Live board update in project room
    IO-->>FE_User: Real-time badge + toast notification in user room
```

---

## 4. AI Intelligence Pipeline & Human Approval Workflow

```mermaid
sequenceDiagram
    actor Lead as Authorized User
    participant UI as AI Intelligence UI
    participant AIAPI as AI Controller & Guardrails
    participant Ret as Permission-Aware Context Retriever
    participant LLM as Configurable LLM Provider
    participant DB as MongoDB AIRecommendations & AuditLogs
    participant Domain as Task / Project Domain Service

    Lead->>UI: Request Meeting Action Extraction / Risk Analysis
    UI->>AIAPI: POST /api/v1/ai/meetings/:id/analyze
    AIAPI->>Ret: Fetch notes & project scope filtered by user ACLs
    Ret->>DB: Query authorized records only
    Ret-->>AIAPI: Bounded sanitized context slice
    AIAPI->>LLM: Prompt with delimiter-isolated untrusted data
    alt LLM fails or key unconfigured
        LLM-->>AIAPI: Error / Timeout
        AIAPI-->>UI: 200 Graceful Fallback with deterministic metrics & notice
    else Valid structured JSON response
        LLM-->>AIAPI: Proposed actions + explanations
        AIAPI->>AIAPI: Validate schema & verify cited IDs are in allowed set
        AIAPI->>DB: Save AIInsights + AIRecommendations with status pending
        AIAPI-->>UI: Return insights & pending proposals
        Note over Lead,UI: No workspace mutation occurs automatically
        Lead->>UI: Click Approve on Recommendation #1
        UI->>AIAPI: POST /api/v1/ai/recommendations/:recId/approve
        AIAPI->>Domain: Re-verify write permission & execute task creation
        Domain->>DB: Persist Task + update Recommendation approved + AuditLog
        AIAPI-->>UI: 200 Approved & Executed
    end
```

---

## 5. GitHub Integration & Webhook Synchronization Flow

```mermaid
flowchart LR
    GH["GitHub Event: push, pull_request, branch"] -- "POST + X-Hub-Signature-256" --> RawMW["Express Raw Body Middleware"]
    RawMW --> SigCheck{"HMAC SHA-256 timingSafeEqual Valid?"}
    SigCheck -- "No" --> Reject["401 Unauthorized + Security Log"]
    SigCheck -- "Yes" --> Dedupe{"Delivery ID Already Processed?"}
    Dedupe -- "Yes" --> Ack["200 Already Processed"]
    Dedupe -- "No" --> Parser["Parse Repo, Branch, Commits, PRs & Extract Task Keys"]
    Parser --> Store["Persist CodeActivity & Link to Project/Tasks"]
    Store --> Notify["Write ActivityLog + Emit Socket.IO github:activity"]
```

---

## 6. ~500-Team Unified Workspace Scalability Strategy

```mermaid
flowchart TB
    WS["Unified Workspace: ~500 Teams, ~5k-10k Users"]
    WS --> IndexLayer["Compound Indexes Leading With workspaceId"]
    WS --> PaginationLayer["Server-Side Paginated & Debounced Search, limit <= 100"]
    WS --> RoomLayer["Fine-Grained Socket Rooms: project:{id} & user:{id}"]
    WS --> AILayer["Bounded AI Retrieval: Top-K Indexed Matches & Aggregates"]

    IndexLayer --> Perf["Predictable <300ms API Latency"]
    PaginationLayer --> Perf
    RoomLayer --> Perf
    AILayer --> Perf
```
