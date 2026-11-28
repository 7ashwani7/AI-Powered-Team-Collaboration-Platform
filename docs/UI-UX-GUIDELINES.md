# Enterprise UI/UX Design System & Guidelines

**Document Version:** 1.0  
**Phase:** 04 — UI/UX Design System  
**Dependencies:** Phase 01 (`PROJECT-OVERVIEW.md`, `REQUIREMENTS.md`), Phase 02 (`ARCHITECTURE.md`)  

---

## 1. Design Philosophy & Strict Guardrails

The platform interface is an **enterprise B2B operations & collaboration workspace** built for daily high-density engineering and management workflows across ~500 teams. Clarity, speed, contrast, and consistency take absolute precedence over visual decoration.

### 1.1 Mandatory Rules
- **Iconography:** Use **`lucide-react`** SVG icons exclusively (`16px` inline, `18px` nav/buttons, `20px–24px` headers/empty states). **Zero emoji icons** anywhere in UI chrome, statuses, or headings.
- **Button Geometry:** **Rectangular enterprise buttons** (`6px` / `rounded-md` border radius). **Never use pill-shaped (`rounded-full`) action buttons.**
- **Color Restraint:** Neutral Slate surfaces paired with crisp Cobalt Blue (`#2563EB`) primary interactive accents. **Zero purple gradients**, zero neon glows, and zero unnecessary glassmorphism (`backdrop-blur` avoided on cards/panels).
- **Zero Fake Content:** Never display fabricated user counts, fake testimonials, sample placeholder analytics, AI stock portraits, or `"Made with AI"` marketing badges.
- **Subtle Motion Only:** Transitions are `150ms cubic-bezier(0.16, 1, 0.3, 1)` for hover/drawer states only, obeying `@media (prefers-reduced-motion: reduce)`. Zero distracting animations or custom cursor effects.
- **Design Reference Note:** Because no external reference images were attached to the project prompt, this document defines a clean, vendor-neutral enterprise SaaS system without inventing unrequested reference details.

---

## 2. Color System — Light Mode & Dark Mode

The theme system uses **semantic CSS custom properties** mapped to Tailwind utility tokens (`darkMode: 'class'` on `<html>`).

- **Initial Load Behavior:** Reads `localStorage.getItem('theme_preference')` (`light` | `dark` | `system`). When unset or `'system'`, inspects `window.matchMedia('(prefers-color-scheme: dark)')` and listens for OS changes.
- **Persistence:** Updating via the header Theme Switcher persists immediately to `localStorage` and syncs to `Users.preferences.theme` when authenticated.
- **WCAG AA Compliance:** Primary text-on-surface combinations exceed `7:1` contrast; secondary text exceeds `4.5:1`; interactive focus rings and borders exceed `3:1`.

### 2.1 Semantic Color Tokens

| Token | Light Mode Value | Dark Mode Value | Usage |
| :--- | :--- | :--- | :--- |
| `--bg-canvas` | `#F8FAFC` (Slate 50) | `#090D16` (Deep Charcoal Slate) | Main page background |
| `--bg-surface` | `#FFFFFF` (Pure White) | `#111827` (Slate 900) | Cards, panels, tables, sidebar |
| `--bg-elevated` | `#FFFFFF` | `#1E293B` (Slate 800) | Modals, dropdowns, popovers, AI drawer |
| `--bg-subtle` | `#F1F5F9` (Slate 100) | `#162032` | Table headers, secondary panels, code chips |
| `--bg-hover` | `#E2E8F0` (Slate 200) | `#1F2937` | Row hover, sidebar item hover |
| `--border-default` | `#E2E8F0` | `#263244` | Card borders, dividers, table cells |
| `--border-strong` | `#CBD5E1` | `#3B4A62` | Inputs, active borders, Kanban column outlines |
| `--text-primary` | `#0F172A` (Slate 900) | `#F8FAFC` (Slate 50) | Headings, primary data values, titles |
| `--text-secondary` | `#475569` (Slate 600) | `#CBD5E1` (Slate 300) | Descriptions, table labels, metadata |
| `--text-muted` | `#64748B` (Slate 500) | `#94A3B8` (Slate 400) | Timestamps, placeholders, breadcrumbs |
| `--accent-primary` | `#2563EB` (Blue 600) | `#3B82F6` (Blue 500) | Primary CTA buttons, active links, focus border |
| `--accent-primary-hover` | `#1D4ED8` (Blue 700) | `#2563EB` (Blue 600) | Primary CTA hover |
| `--accent-soft` | `#EFF6FF` (Blue 50) | `#172554` (Blue 950/60) | Active nav background, selected tab tint |
| `--accent-text` | `#1D4ED8` | `#93C5FD` | Text/icons inside soft accent surfaces |
| `--status-success` | `#15803D` / `#DCFCE7` bg | `#4ADE80` / `#052E16` bg | Done tasks, healthy projects, verified badges |
| `--status-warning` | `#B45309` / `#FEF3C7` bg | `#FBBF24` / `#451A03` bg | At-risk projects, approaching deadlines, medium risk |
| `--status-danger` | `#B91C1C` / `#FEE2E2` bg | `#F87171` / `#450A0A` bg | Overdue tasks, blocked states, errors, critical alerts |
| `--status-info` | `#0369A1` / `#E0F2FE` bg | `#38BDF8` / `#082F49` bg | Informational banners, PR open states, AI notices |

### 2.2 Analytics Chart Palette (Zero Purple Gradients)
Charts use solid high-contrast strokes and fills:
1. Primary Blue: `#2563EB` (Light) / `#3B82F6` (Dark)
2. Teal: `#0D9488` / `#2DD4BF`
3. Amber: `#D97706` / `#FBBF24`
4. Crimson: `#DC2626` / `#F87171`
5. Slate Steel: `#475569` / `#94A3B8`
6. Emerald: `#16A34A` / `#4ADE80`

---

## 3. Typography & Visual Hierarchy

- **Primary Sans Font:** `'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif`
- **Monospace Font:** `'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace` (used for Task Keys like `CORE-142`, GitHub commit SHAs, timestamps, version numbers, and code snippets).
- **Numeric Alignment:** Apply `tabular-nums` on KPI cards, progress percentages, task counts, and table columns so numeric updates never cause horizontal layout jitter.

| Scale Token | Size / Line-Height | Weight | Usage |
| :--- | :--- | :---: | :--- |
| `text-page-title` | `24px / 32px` (`1.5rem`) | `600` (Semibold) | Top page headers (`Dashboard`, `Projects`, `Analytics`) |
| `text-section-title` | `18px / 26px` (`1.125rem`) | `600` (Semibold) | Section headings, modal titles, drawer headers |
| `text-card-title` | `15px / 22px` (`0.9375rem`) | `600` (Semibold) | Card titles, Kanban column headers |
| `text-body` | `14px / 20px` (`0.875rem`) | `400` / `500` | Standard UI text, forms, descriptions, table cells |
| `text-caption` | `12px / 16px` (`0.75rem`) | `500` | Badges, helper text, metadata timestamps, breadcrumbs |
| `text-micro` | `11px / 14px` (`0.6875rem`) | `600` (Uppercase) | Sidebar group labels (`WORKSPACE`, `INTELLIGENCE`) |

---

## 4. Spacing, Layout & Breakpoints

### 4.1 Spacing Grid (4px Base)
- Micro gaps (icon + label, badge padding): `4px` (`gap-1`), `8px` (`gap-2`)
- Form fields, compact card padding: `12px` (`p-3`) to `16px` (`p-4`)
- Standard enterprise card / modal padding: `20px` (`p-5`) to `24px` (`p-6`)
- Page container padding: `16px` on mobile, `24px` on tablet/desktop (`p-4 md:p-6`)
- Max readable content width on dense dashboards/tables: `max-w-[1600px] mx-auto`

### 4.2 Responsive Breakpoints

| Breakpoint | Width | Layout Adaptation |
| :--- | :--- | :--- |
| **Mobile (`< 640px`)** | `360px – 639px` | Drawer-style collapsible sidebar overlay, single-column KPI & project cards, horizontal scroll container on Kanban/DataTables, compact top bar. |
| **Tablet (`md: >= 768px`)** | `768px – 1023px` | 2-column KPI grid, toggleable sidebar rail, split modal/drawer details. |
| **Desktop (`lg: >= 1024px`)** | `1024px – 1279px` | Persistent collapsible left sidebar (`240px` expanded / `64px` icon rail), 3–4 column KPI grids, multi-column task boards. |
| **Wide Desktop (`xl: >= 1280px`)** | `>= 1280px` | Full enterprise workspace layout with optional side-by-side Task/Document detail split view and dockable AI Assistant drawer (`400px`). |

---

## 5. Application Shell & Navigation Architecture

### 5.1 `AppShellLayout` Structure
1. **Left Primary Sidebar (`240px` expanded / `64px` collapsed):**
   - **Workspace Switcher** anchored at top (dropdown showing authorized workspaces + `"Create Workspace"` action).
   - **Core Group:**
     - `Dashboard` (`/dashboard`, `LayoutDashboard` icon)
     - `Teams` (`/teams`, `Users` icon — searchable directory built for ~500 teams)
     - `Projects` (`/projects`, `FolderKanban` icon)
     - `My Tasks` (`/tasks`, `CheckSquare` icon)
   - **Collaboration Group:**
     - `Meetings` (`/meetings`, `CalendarClock` icon)
     - `Documents` (`/documents`, `FileText` icon)
     - `Code Activity` (`/code-activity`, `GitPullRequest` icon)
   - **Intelligence & Insights Group:**
     - `Analytics` (`/analytics`, `BarChart3` icon)
     - `AI Assistant` (`/ai-assistant`, `BrainCircuit` or `MessageSquareCode` Lucide icon)
     - `Recommendations` (`/ai-recommendations`, `ListChecks` icon with live pending count badge)
   - **Administration Footer (Role-gated):**
     - `Workspace Settings` (`/settings/workspace`, `Settings` icon)
     - `Audit Logs` (`/settings/audit-logs`, `ShieldCheck` icon — `owner` / `admin` only)
2. **Sticky Top Header (`56px` height):**
   - Mobile sidebar menu toggle (`Menu` icon)
   - Contextual breadcrumb / page title
   - Global quick search trigger (`Search` icon + `Ctrl+K` shortcut hint for authorized tasks/projects/docs/teams)
   - Quick AI Assistant toggle button (`Bot` / `BrainCircuit` rectangular button)
   - Theme Switcher (`Sun` / `Moon` rectangular icon button toggling Light/Dark cleanly)
   - Notification Bell (`Bell` icon + crisp rectangular unread count badge)
   - User Profile Menu (Avatar initials badge, name, workspace role, Profile/Sessions, Sign Out)
3. **Auth & Legal Layout (`AuthLayout`):**
   - Centered, clean rectangular card (`max-w-[440px]`) on `--bg-canvas` with brand wordmark, Theme Switcher in top-right corner, and footer links to Privacy Policy (`/privacy-policy`) and Terms & Conditions (`/terms`). Zero fake hero stats or testimonials.

---

## 6. Reusable Component Library Specification (`src/components/ui/`)

Every visible interactive control maps to a reusable primitive implementing keyboard navigation, focus rings (`focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]`), and consistent Light/Dark styling:

| Component | Variants / Props | Design Rules |
| :--- | :--- | :--- |
| **`Button`** | `variant`: `primary`, `secondary`, `outline`, `ghost`, `danger`; `size`: `sm` (`32px`), `md` (`36px`), `lg` (`42px`); `loading`, `leftIcon` | Strictly rectangular (`rounded-md`). Never `rounded-full`. Shows inline Lucide `Loader2` spinner when `loading=true` and disables repeat clicks. |
| **`Input` / `Textarea` / `Select`** | `label`, `error`, `hint`, `required`, `leftIcon` | `36px` standard input height, `rounded-md`, clear 1px border (`--border-strong`), crimson error ring + inline validation message underneath. |
| **`Badge`** | `variant`: `neutral`, `info`, `success`, `warning`, `danger` | Subtle rectangular status tags (`rounded` `4px`, `12px` font weight `500`), crisp semantic borders. |
| **`Card`** | `header`, `actions`, `padding`, `noPadding` | Flat surface (`--bg-surface`), `1px solid var(--border-default)`, `rounded-lg` (`8px`), subtle shadow only on elevated popovers. |
| **`DataTable`** | `columns`, `data`, `loading`, `emptyState`, `pagination`, `sortConfig` | Essential for ~500 teams, task lists, member directories, audit logs. Supports sticky headers, tabular numbers, server pagination bar. |
| **`Modal` & `Drawer`** | `isOpen`, `onClose`, `title`, `size` (`sm`, `md`, `lg`, `xl`), `footer` | Esc-key close, backdrop click close, focus trap, accessible `aria-modal="true"`. |
| **`ConfirmDialog`** | `title`, `description`, `confirmLabel`, `variant` (`danger` / `primary`) | Required before destructive actions (delete task/project, remove member) and AI Recommendation approvals. |
| **`Tabs`** | `items`, `activeKey`, `onChange` | Sharp bottom-border underline tabs (`border-b-2`) for Project sub-views (Overview, Board, List, Calendar, Meetings, Docs, Code, Activity). |
| **`UserAvatar`** | `name`, `avatarUrl`, `size` (`xs`, `sm`, `md`, `lg`) | Deterministic neutral initials fallback when `avatarUrl` is null—never generic stock faces. |
| **`ToastContainer`** | `success`, `error`, `warning`, `info` | Top-right / bottom-right stacked notifications with dismiss (`X`) button and auto-timeout. |

---

## 7. Loading, Empty, Error & AI Governance States

### 7.1 Loading States
- **Initial Page / Panel Load:** Structural `Skeleton` placeholders matching the exact geometry of KPI cards, table rows, Kanban columns, or document panels—preventing layout shift.
- **Background Refetch / Action:** Subtle inline spinner inside the triggering button (`Save`, `Create Task`, `Approve`) without blanking out already loaded workspace content.

### 7.2 Meaningful Empty States
Never display fabricated data when a module has zero records. Every `EmptyState` component displays:
1. Relevant muted `lucide-react` icon (`40px` inside a neutral `48px` square container).
2. Honest, concrete headline (e.g., `"No tasks in this project yet"`, `"No teams match your search"`, `"GitHub integration not connected"`).
3. Brief 1-sentence explanation of what appears here once created/connected.
4. Actionable primary rectangular button **only if the current user holds permission** to perform that action (otherwise read-only guidance).

### 7.3 Error & Degraded States
- **Inline Validation Error:** Displayed directly below offending form inputs (`aria-invalid="true"`).
- **API / Network Error Banner:** `ErrorBanner` displaying sanitized server error message plus a real `Retry` button wired to refetch.
- **Permission Denied (`403`):** Dedicated clean access state explaining the required workspace/team/document permission without leaking hidden resource titles.
- **AI Degraded / Unconfigured State:** Clear notice (`"AI provider is currently unavailable; displaying deterministic project metrics only."`) so operational workflows continue seamlessly.
- **AI Recommendation Approval Card:** Every pending AI recommendation clearly displays: (1) proposed action summary, (2) source data rationale, (3) target project/task impact preview, and (4) explicit **`Approve & Apply`** and **`Reject`** rectangular buttons.
