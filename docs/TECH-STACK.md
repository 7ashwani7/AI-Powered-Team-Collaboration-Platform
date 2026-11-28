# Technology Stack & Engineering Standards

**Document Version:** 1.0  
**Phase:** 02 — System Architecture  

---

## 1. Stack Selection Matrix

Every component below adheres strictly to the non-negotiable development rules (JavaScript/JSX only, React + Vite + Tailwind CSS, Node.js + Express + MongoDB + Mongoose, modular backend AI layer).

### 1.1 Frontend Stack
| Layer | Technology | Rationale |
| :--- | :--- | :--- |
| **UI Library** | **React 18+ (JavaScript / JSX only)** | Mature ecosystem, predictable component composition, `React.lazy` code splitting; strictly `.js` / `.jsx` files (no TypeScript/TSX). |
| **Build Tool** | **Vite** | Instant HMR, fast ESM bundling, clean environment variable scoping (`VITE_*`), zero-bloat config. |
| **Styling & Theme** | **Tailwind CSS v3/v4 + CSS Variables** | Utility-first layout speed paired with semantic CSS custom properties (`--bg-surface`, `--text-primary`, `--border-subtle`) for seamless Light/Dark Mode parity. |
| **Routing** | **React Router v6/v7** | Declarative nested layouts, route-level auth/workspace guards, lazy-loaded module routes. |
| **Icons** | **Lucide React (`lucide-react`)** | Crisp, uniform enterprise SVG iconography; fulfills strict ban on emoji icons. |
| **Data Visualization** | **Recharts** (or pure responsive SVG + Recharts) | Composable React chart primitives bound cleanly to theme CSS variables for Light/Dark analytics without hardcoded flashy gradients. |
| **Real-Time Client** | **Socket.IO Client (`socket.io-client`)** | Reconnect resilience, JWT auth handshake, room-scoped event listening. |
| **Date & Form Utilities** | **date-fns** | Lightweight tree-shakable date formatting/calendar calculations (smaller bundle than Moment.js). |

### 1.2 Backend Stack
| Layer | Technology | Rationale |
| :--- | :--- | :--- |
| **Runtime** | **Node.js (v20+ LTS / verified v26.13.1 local)** | Native `fetch`, modern ESM/CommonJS stability, high async I/O throughput for REST + Socket.IO + LLM calls. |
| **Web Framework** | **Express.js** | Battle-tested middleware pipeline, explicit raw-body webhook routing, clean REST composition. |
| **Database & ODM** | **MongoDB + Mongoose** | Flexible document structures for nested agendas/versions/AI insights alongside strict Mongoose schemas, validation, and compound indexing for ~500 teams. |
| **Authentication & Crypto** | **jsonwebtoken**, **bcryptjs**, Node native **`crypto`** | Industry-standard signed JWTs, salted bcrypt password hashing, AES-256-GCM token encryption, SHA-256 token hashing & HMAC webhook verification. |
| **Input Validation** | **Zod** | Schema-first declarative request & AI JSON output validation in pure JavaScript with clear structured error formatting. |
| **Real-Time Server** | **Socket.IO** | Bidirectional room-based event engine cleanly integrated with the HTTP server. |
| **File Uploads** | **Multer** | Multipart form parsing with configurable memory/disk storage, file size caps, and MIME filtering. |
| **Security Middleware** | **helmet**, **cors**, **express-rate-limit**, **cookie-parser** | Defense-in-depth HTTP headers, strict origin allowlists, brute-force throttling, secure httpOnly cookie parsing. |
| **Email Transport** | **Nodemailer** | Standard SMTP integration for email verification, password reset, and workspace invites with dev-safe fallback transport. |

### 1.3 AI Intelligence Layer
| Layer | Technology | Rationale |
| :--- | :--- | :--- |
| **LLM Integration** | **Configurable Backend Adapters** (OpenAI REST / Google Gemini REST / Anthropic REST via native `fetch` or official SDKs) | Keeps provider switching trivial via `AI_PROVIDER` env var without locking business logic to one vendor. |
| **Validation & Guardrails** | **Zod** + custom prompt isolation & context allowlist validator | Guarantees structured outputs (`AIInsights`, `AIRecommendations`) cannot leak or reference unauthorized IDs. |

### 1.4 Quality, Testing & Tooling
| Layer | Technology | Rationale |
| :--- | :--- | :--- |
| **Linting & Formatting** | **ESLint** + **Prettier** | Enforces clean JS/JSX syntax, React hooks rules, unused variable checks, and consistent formatting across monorepo. |
| **Backend Testing** | **Vitest** (or Jest) + **Supertest** + **mongodb-memory-server** (or isolated test DB) | Fast isolated API, RBAC, tenant-isolation, webhook HMAC, and AI guardrail integration tests. |
| **Frontend Testing** | **Vitest** + **React Testing Library** + **jsdom** | Tests forms, validations, theme toggle, permission UI gating, and real-state rendering without mocking away core flows. |

---

## 2. Explicit Rejections & Rationale

| Rejected Choice | Reason for Rejection |
| :--- | :--- |
| **TypeScript / TSX** | Explicitly prohibited by project non-negotiable rules (`JavaScript` and `JSX only`). |
| **Global Redux / Heavy Boilerplate Stores** | Unnecessary complexity; modular React Contexts (`Auth`, `Workspace`, `Theme`, `Socket`, `Notification`) plus clean service hooks provide simpler, transparent state management. |
| **Heavy Rich-Text Frameworks Requiring Unsafe HTML** | Structured Markdown/block editor rendered safely without raw unsanitized HTML injection keeps XSS surface minimal and Document Version diffs human-readable. |
| **Client-Side LLM Calls** | Explicitly prohibited; exposes API keys and bypasses workspace RBAC/ACL filtering and audit logging. |
| **Multi-Database Sharding in v1.0** | Premature operational complexity; single MongoDB database with `workspaceId`-leading compound indexes handles ~500 teams comfortably while supporting future shard-key migration on `workspaceId`. |

---

## 3. Environment Configuration Contract (Planned for Phase 05)

### Backend Variables (`backend/.env.example`)
- `NODE_ENV`, `PORT`, `CLIENT_ORIGIN`
- `MONGODB_URI`
- `JWT_ACCESS_SECRET`, `JWT_ACCESS_EXPIRES_IN`, `JWT_REFRESH_SECRET`, `JWT_REFRESH_EXPIRES_IN`
- `INTEGRATION_ENCRYPTION_KEY` (32-byte hex/base64 key for GitHub token encryption)
- `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `GITHUB_CALLBACK_URL`, `GITHUB_WEBHOOK_SECRET`
- `AI_PROVIDER` (`openai` | `gemini` | `anthropic` | `disabled`), `AI_API_KEY`, `AI_MODEL`, `AI_MAX_TOKENS_PER_REQUEST`, `AI_DAILY_WORKSPACE_TOKEN_LIMIT`
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM`
- `UPLOAD_MAX_SIZE_MB`, `UPLOAD_DIR`

### Frontend Variables (`frontend/.env.example`)
- `VITE_API_BASE_URL` (e.g., `http://localhost:5000/api/v1`)
- `VITE_SOCKET_URL` (e.g., `http://localhost:5000`)
- *(Strictly zero secret keys or API tokens in `VITE_*` variables.)*
