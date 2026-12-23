# BugTrack AI

**Full-Stack AI-Assisted Bug Tracking, Triage & Root Cause Investigation Platform (MERN + NVIDIA NIM)**

BugTrack AI is a collaborative defect management platform designed to help QA testers, developers, and engineering administrators report, prioritize, investigate, and resolve software issues through structured workflows, role-enforced lifecycle gates, and AI-assisted technical analysis.

![Node.js](https://img.shields.io/badge/Node.js-20%2B-339933?style=flat-square&logo=node.js&logoColor=white)
![React](https://img.shields.io/badge/React-18.3-61DAFB?style=flat-square&logo=react&logoColor=black)
![Express](https://img.shields.io/badge/Express-4.21-000000?style=flat-square&logo=express&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-Mongoose_8-47A248?style=flat-square&logo=mongodb&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-6.1-646CFF?style=flat-square&logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3.4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)
![NVIDIA NIM](https://img.shields.io/badge/NVIDIA_NIM-Nemotron_3.5_VL-76B900?style=flat-square&logo=nvidia&logoColor=white)

---

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [Features and Role Permissions](#2-features-and-role-permissions)
3. [Technology Stack](#3-technology-stack)
4. [Architecture and Folder Structure](#4-architecture-and-folder-structure)
5. [Installation and Setup](#5-installation-and-setup)
6. [Security Architecture and Audit Status](#6-security-architecture-and-audit-status)
7. [Testing](#7-testing)
8. [Code0 AI-Assisted Development & Problem Solving](#8-code0-ai-assisted-development--problem-solving)
9. [AI Integration and Known Limitations](#9-ai-integration-and-known-limitations)
10. [Application Screenshots](#10-application-screenshots)
11. [Deployment (Render)](#11-deployment-render)
12. [API and Database Reference](#12-api-and-database-reference)
13. [Assessment Notes and Reflections](#13-assessment-notes-and-reflections)

---

## 1. Project Overview

### The Problem

In real software teams, defect reports often arrive without consistent reproduction steps, browser/OS context, console errors, or API error payloads. Developers lose time clarifying basic context before isolating root causes, while QA testers lack enforceable handoff gates between developer fixes and verified issue closure.

### How BugTrack AI Helps

BugTrack AI centralizes structured defect evidence, enforces a strict bug lifecycle across **Admin**, **Developer**, and **Tester** roles, and adds an on-demand AI investigation workflow backed by NVIDIA NIM (`nvidia/nemotron-3.5-super-vl-120b-a12b`) to help teams answer five core debugging questions:

1. **What failed** and under what environment, browser, and OS conditions?
2. **What technical root causes** are plausible given the supplied logs, API errors, and steps?
3. **Which application module or component** should an engineer inspect first?
4. **What severity and priority** are recommended based on user impact?
5. **What concrete debugging steps** should the assigned developer take next?

All AI findings are stored as **unverified engineering recommendations** requiring human review; the AI never closes bugs, changes statuses, or overrides severity automatically.

### Bug Lifecycle

```mermaid
flowchart LR
    New["New (Reported by Tester/Admin)"] --> Assigned["Assigned (Developer Assigned by Admin)"]
    Assigned --> InProgress["In Progress (Developer Investigating)"]
    InProgress --> Fixed["Fixed (Resolution Notes Added)"]
    Fixed --> Closed["Closed (Verified by Tester/Admin)"]
    Fixed --> Reopened["Reopened (Verification Failed)"]
    Closed --> Reopened
    Reopened --> InProgress
    Reopened --> Assigned
```

---

## 2. Features and Role Permissions

### Verified Implemented Features

- **Authentication & Admin-Verified Onboarding:** `bcryptjs` password hashing, signed JWT authentication (`Authorization: Bearer` and `HttpOnly` cookie support), `tokenVersion`-based session revocation on logout/role change/deactivation, and mandatory administrator approval for public registrations (`PENDING -> APPROVED | REJECTED`).
- **Role-Based Access Control (RBAC):** Backend-enforced route and service-level authorization across `ADMIN`, `DEVELOPER`, and `TESTER` roles, scoped strictly by project membership.
- **Project & Member Management:** Create, edit, archive, and delete projects with unique uppercase project keys (`CHK`, `IAM`, `MAC`), enforcing that only active and approved users can be added as members.
- **Structured Bug Reporting & Assignment:** Backend-generated sequential identifiers (`BUG-1001`, `BUG-1002`, ...) using an atomic MongoDB `Counter`, capturing affected module, reproduction steps, expected vs. actual behavior, environment, browser, OS, console logs, and API error details.
- **Severity, Priority & Lifecycle Enforcement:** Backend state-machine validation for status transitions, role-restricted editing, resolution notes, and full `statusHistory` tracking.
- **Comments & Activity Audit Trail:** Per-bug threaded investigation comments and immutable workspace `Activity` records for reporting, assignment, status transitions, comments, and AI analyses.
- **Protected Screenshot Attachments:** Multi-file image uploads (up to 5 screenshots per bug, 5 MB max each) validated via binary magic-byte inspection (`PNG`, `JPG`, `WEBP`), stored via a storage abstraction, and served exclusively through authenticated, project-authorized endpoints.
- **Related / Duplicate Bug Detection:** Application-level token similarity scoring across titles, descriptions, projects, and modules to surface related issues without auto-merging.
- **Dashboard & Analytics:** MongoDB aggregation pipelines powering 8 KPI cards and 5 interactive Recharts charts (severity distribution, status breakdown, monthly reporting trend, bugs by project, and developer resolution overview), scoped to the authenticated user's authorized projects.
- **AI-Assisted Bug Investigation:** On-demand NVIDIA NIM investigation with Zod-validated JSON output, collapsible investigation panel, copyable findings, non-destructive analysis history, re-analysis support, and transparent error/fallback banners.
- **Responsive UI & Theme Support:** Light and dark mode themes, responsive navigation, searchable/filterable/paginated bug tables, and keyboard-accessible modals.

### Roles & Permissions Matrix

| Capability | Admin | Developer | Tester |
| --- | :---: | :---: | :---: |
| Approve / reject pending registrations | Yes | No | No |
| Create users, change roles, deactivate accounts | Yes | No | No |
| Create / edit / archive / delete projects & manage members | Yes | No | No |
| View workspace-wide projects, bugs, and analytics | Yes | Project-scoped | Project-scoped |
| Report new bugs & attach screenshots | Yes | No | Yes (assigned active projects) |
| Edit bug details / severity / priority | Yes (all fields) | Resolution notes (assigned bugs) | Own reported bugs (non-closed) |
| Assign developers to bugs | Yes | No | No |
| Move `Assigned` / `Reopened` -> `In Progress` -> `Fixed` | Yes | Yes (assigned bugs) | No |
| Verify fixes (`Fixed` -> `Closed`) or reopen (`Fixed`/`Closed` -> `Reopened`) | Yes | No | Yes (assigned projects) |
| Run & review AI investigations | Yes | Yes (authorized bugs) | Yes (authorized bugs) |
| Add investigation comments & view protected screenshots | Yes | Yes (authorized bugs) | Yes (authorized bugs) |
| Delete bug reports | Yes | No | No |

### Development Sample Seed Accounts

Running `npm run seed` on an empty database creates 4 sample accounts (local development/demo only; password `Password123!`), 3 projects, and 6 sample bug reports:

| Role | Name | Email | Development Password |
| --- | --- | --- | --- |
| `ADMIN` | Anish Kumar | `admin@bugtrack.dev` | `Password123!` |
| `DEVELOPER` | Suraj Verma | `suraj.dev@bugtrack.dev` | `Password123!` |
| `DEVELOPER` | Sunny Sharma | `sunny.dev@bugtrack.dev` | `Password123!` |
| `TESTER` | Priya Nair | `priya.qa@bugtrack.dev` | `Password123!` |

> Do not use sample seed credentials in production. Use `npm run provision:admin` for production initial administrator setup.

---

## 3. Technology Stack

Versions below are verified directly against `package.json`, `client/package.json`, and `server/package.json`.

| Layer | Technology | Version | Purpose |
| --- | --- | --- | --- |
| **Frontend** | React (`react`, `react-dom`) | `^18.3.1` | Component-based single-page application UI |
| | Vite (`vite`, `@vitejs/plugin-react`) | `^6.1.0` | Fast dev server, API proxy, and production bundling into `client/dist` |
| | Tailwind CSS (`tailwindcss`) | `^3.4.17` | Utility-first styling, responsive layouts, and dark mode theming |
| | React Router (`react-router-dom`) | `^7.1.5` | Client-side routing and role/auth route guards |
| | TanStack Query (`@tanstack/react-query`) | `^5.66.0` | Server-state caching, invalidation, and request lifecycle management |
| | Axios (`axios`) | `^1.7.9` | HTTP client with Bearer token and `X-CSRF-Token` interceptors |
| | React Hook Form (`react-hook-form`) & Zod | `^7.54.2` / `^3.24.2` | Schema-driven client form validation |
| | Recharts (`recharts`) | `^2.15.1` | Interactive analytics and dashboard charts |
| | Lucide React (`lucide-react`) | `^0.474.0` | Consistent UI iconography |
| **Backend** | Node.js (ESM) | `>=20.0.0` | Server runtime (`"type": "module"`) |
| | Express.js (`express`) | `^4.21.2` | REST API server and production single-origin SPA host |
| | MongoDB & Mongoose (`mongoose`) | `^8.9.5` | Document persistence, indexing, and analytics aggregation pipelines |
| | JWT (`jsonwebtoken`) & `bcryptjs` | `^9.0.2` / `^2.4.3` | Stateless token signing (`HS256`) and password hashing |
| | Zod (`zod`) | `^3.24.2` | Request payload validation and AI JSON response schema verification |
| | Multer (`multer`) | `^2.5.0` | Multipart image upload handling with memory buffer validation |
| | Helmet, CORS, `cookie-parser`, `express-rate-limit` | `^8.0.0` / `^2.8.5` / `^1.4.7` / `^7.5.0` | Security headers, origin controls, cookie parsing, and abuse throttling |
| **AI** | OpenAI SDK (`openai`) -> NVIDIA NIM | `^4.83.0` | OpenAI-compatible client targeting `nvidia/nemotron-3.5-super-vl-120b-a12b` |
| **Testing** | Vitest, Supertest, `mongodb-memory-server` | `^3.0.5` / `^7.0.0` / `^10.1.4` | Automated API, auth, RBAC, security, AI, and SPA integration tests |
| **Deployment** | Render Web Service (`render.yaml`) | Blueprint | Single-root unified frontend + backend Node deployment |

---

## 4. Architecture and Folder Structure

### System Architecture

BugTrack AI uses a **single-origin modular monolith** architecture. In production (`NODE_ENV=production`), Express serves both the `/api/*` endpoints and the compiled React SPA from `client/dist`, eliminating split-origin deployment complexity while enforcing JSON `404` responses for unknown `/api/*` routes.

```mermaid
flowchart TB
    Browser["Browser Client (React 18 + Vite + Tailwind)"]
    Render["Single-Origin Express Server (Node.js 20+)"]
    Static["Static SPA Assets (client/dist)"]
    SecMW["Security Middleware (Helmet, CORS, CSRF, Rate Limiters)"]
    AuthMW["Auth & RBAC Middleware (JWT HS256 + tokenVersion + Roles)"]
    Controllers["REST Controllers & Zod Validators"]
    Services["Domain Services (Bug Lifecycle, Bootstrap, Activity, Storage)"]
    AIService["AI Investigation Service (Prompt Fencing + Zod Parser + Fallback)"]
    Storage["LocalFileStorage (server/uploads + Magic-Byte & Path Guards)"]
    Mongo["MongoDB / MongoDB Atlas (7 Collections + Indexes)"]
    Nvidia["NVIDIA NIM API (nvidia/nemotron-3.5-super-vl-120b-a12b)"]

    Browser -->|"HTTPS / Same-Origin Requests"| Render
    Render -->|"Non-API Routes"| Static
    Render -->|"/api/*"| SecMW
    SecMW --> AuthMW
    AuthMW --> Controllers
    Controllers --> Services
    Controllers --> AIService
    Services --> Mongo
    Services --> Storage
    AIService --> Mongo
    AIService --> Storage
    AIService -->|"OpenAI-Compatible Chat Completions"| Nvidia
```

### Repository Structure

```text
BugTrack-AI/
├── client/
│   ├── src/
│   │   ├── api/                 # Axios client (Bearer + CSRF interceptor) & API endpoint modules
│   │   ├── components/          # AppLayout, badges, charts, modals, ThemeToggle, AIInvestigationPanel
│   │   ├── context/             # AuthContext and ThemeContext
│   │   ├── pages/               # Login, Register, Dashboard, Projects, ProjectDetail, BugsList,
│   │   │                        # CreateBug, BugDetail, AIInvestigations, Analytics, Team, Settings
│   │   └── utils/               # Date and status/severity helpers
│   ├── dist/                    # Production Vite build output (gitignored)
│   ├── package.json
│   └── vite.config.js
├── server/
│   ├── src/
│   │   ├── config/              # env.js (root .env loader), database.js, nvidia.js
│   │   ├── controllers/         # auth, user, project, bug, comment, ai, analytics
│   │   ├── middleware/          # auth, role, csrf, rateLimit, upload, error
│   │   ├── models/              # User, Project, Bug, Comment, AIAnalysis, Activity, Counter
│   │   ├── routes/              # Modular Express routers mounted under /api
│   │   ├── services/            # bugService, activityService, bootstrapAdminService, ai/*
│   │   ├── utils/               # ApiError, asyncHandler, generateBugId, jwt, storage, seed, provisionAdmin
│   │   ├── validators/          # Zod schemas (auth, project, bug)
│   │   ├── app.js               # Express application factory (API + CORS + CSRF + SPA fallback)
│   │   └── server.js            # Production/dev server entrypoint
│   ├── uploads/                 # Protected local screenshot storage (gitignored except .gitkeep)
│   ├── vitest.config.js
│   └── package.json
├── docs/
│   └── screenshots/             # 9 application screenshots
├── scripts/
│   ├── dev.js                   # Runs server and client dev processes concurrently
│   └── start-prod.js            # Cross-platform production server launcher
├── .env                         # Single root environment file (gitignored, not committed)
├── .gitignore
├── package.json                 # Unified root orchestration scripts
├── package-lock.json
├── render.yaml                  # Single-service Render deployment blueprint
└── README.md
```

---

## 5. Installation and Setup

### Prerequisites

- **Node.js** `20+` and **npm** `10+`
- **MongoDB** (local instance or MongoDB Atlas cluster)
- **NVIDIA NIM API key** (optional for core bug tracking; required for live AI investigations)

### 1. Clone the Repository

```bash
git clone https://github.com/anuy43660/BugTrack-AI-Frigga.git
cd BugTrack-AI-Frigga
```

### 2. Install Dependencies

Install both server and client packages from the repository root:

```bash
npm run install:all
```

(Or individually via `npm run install:server` and `npm run install:client`.)

### 3. Configure Environment Variables

BugTrack AI loads a single global `.env` file from the **repository root** (excluded from Git via `.gitignore`). Create `.env` in the root directory using the exact variable names read by `server/src/config/env.js` and `server/src/middleware/csrfMiddleware.js`:

```env
PORT=5000
NODE_ENV=development
CLIENT_URL=http://localhost:5173
TRUSTED_ORIGINS=
TRUST_PROXY=false

MONGODB_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/bugtrack_ai?retryWrites=true&w=majority
USE_IN_MEMORY_DB=false

JWT_SECRET=<minimum-32-character-random-secret>
JWT_EXPIRES_IN=7d
BCRYPT_ROUNDS=12

NVIDIA_API_KEY=<your-nvidia-nim-api-key>
NVIDIA_BASE_URL=https://integrate.api.nvidia.com/v1
NVIDIA_MODEL=nvidia/nemotron-3.5-super-vl-120b-a12b
NVIDIA_TIMEOUT_MS=90000

MAX_FILE_SIZE_MB=5
MAX_SCREENSHOTS_PER_BUG=5
UPLOAD_DIR=uploads
```

> Never commit `.env` or embed real API keys, database passwords, or JWT secrets into source code or frontend bundles.

### 4. Provision Initial Administrator (or Seed Sample Data)

Public registration (`POST /api/auth/register`) always creates a `PENDING` `TESTER` account and cannot create administrators.

**Option A — Provision a single operational Admin account (recommended for clean setup/production):**

```bash
BOOTSTRAP_ADMIN_NAME="Workspace Admin" \
BOOTSTRAP_ADMIN_EMAIL="admin@yourdomain.com" \
BOOTSTRAP_ADMIN_PASSWORD="StrongPassword123!" \
npm run provision:admin
```

If an abandoned bootstrap lock needs explicit administrative cleanup when zero admins exist:

```bash
npm run provision:admin -- --recover-lock
```

**Option B — Seed local development demo data (empty database only):**

```bash
npm run seed
```

### 5. Run in Local Development

Start both the Express API (`http://localhost:5000`) and Vite frontend (`http://localhost:5173`) concurrently:

```bash
npm run dev
```

Or start each service independently:

```bash
npm run dev:server
npm run dev:client
```

### 6. Build & Run in Production Mode

Build `client/dist` and serve both frontend and backend from one origin (`http://localhost:5000`):

```bash
npm run render:build
npm start
```

> When previewing `NODE_ENV=production` locally, include `http://localhost:5000` in `CLIENT_URL` or `TRUSTED_ORIGINS` so cookie-authenticated mutations pass strict trusted-origin validation.

### 7. Run Automated Tests

```bash
npm test
```

---

## 6. Security Architecture and Audit Status

### Implemented Security Controls

| Control Area | Implementation in Source Code |
| --- | --- |
| **Public Registration Restriction** | `publicRegisterSchema` strips client-supplied `role`; `POST /api/auth/register` unconditionally creates `role: 'TESTER'` with `approvalStatus: 'PENDING'` and never issues a JWT. |
| **Operational Admin Provisioning** | Separated from public signup into `bootstrapAdminService.js` and `provisionAdmin.js` using a unique `Counter` lock with lease TTL (`status: 'IN_PROGRESS'`, `ownerId`, `expiresAt`), `ownerId`-scoped failure cleanup, and explicit `--recover-lock` recovery when zero admins exist. |
| **JWT Hardening** | `server/src/utils/jwt.js` pins `HS256`, `issuer: 'bugtrack-ai'`, and `audience: 'bugtrack-ai-client'`, validates `sub` as a MongoDB ObjectId, validates integer `tv >= 0` and numeric `exp`, and re-reads the live `User` document on every request. |
| **Immediate Token Revocation** | `User.tokenVersion` (`tv` claim) increments atomically on logout, account deactivation, rejection, and role changes, immediately invalidating previously issued tokens. |
| **Strict Auth Header Parsing** | `authMiddleware.js` validates `/^Bearer\s+([^\s]+)$/` whenever an `Authorization` header is present and fails with `401` rather than falling back to cookies on malformed headers. |
| **CSRF Protection** | `csrfMiddleware.js` blocks `Sec-Fetch-Site: cross-site`, validates `Origin`/`Referer` on all unsafe methods, and unconditionally enforces both a trusted `Origin`/`Referer` and timing-safe double-submit `csrf_token` / `X-CSRF-Token` verification whenever an auth cookie is present (even if an `Authorization` header is also sent). |
| **Trusted-Origin Policy** | `getTrustedOrigins()` builds an allowlist strictly from configured origins (`CLIENT_URL`, `TRUSTED_ORIGINS`, `RENDER_EXTERNAL_URL`, plus configured loopback port in non-production) shared across both CSRF and CORS; `req.get('host')` and `X-Forwarded-Proto` never expand trusted origins. |
| **Trust Proxy & Cookie Alignment** | `TRUST_PROXY` is configurable (`1` in production via `render.yaml`, `false` in dev/test); auth and CSRF cookie `maxAge` tracks `JWT_EXPIRES_IN` dynamically and relies solely on Express `req.secure`. |
| **Password Policy** | `bcryptjs` default cost raised to `12` in non-test environments (`10` in test, backward-compatible with legacy cost-10 hashes) with a 72-byte UTF-8 ceiling to prevent silent bcrypt truncation. |
| **Rate Limiting** | IP-based `authRateLimiter` (30 req / 15 min), per-`${ip}:${email}` `loginRateLimiter` (10 failed logins / 15 min, preventing remote account-lockout DoS), and `aiRateLimiter` (20 req / 15 min). |
| **Project Membership & IDOR Prevention** | Project member assignment validates `{ isActive: true, approvalStatus: 'APPROVED' }`; bug reads, edits, comments, AI triggers, screenshot downloads, and analytics aggregations enforce project membership boundaries for non-admins. |
| **Sensitive Data Minimization** | Colleague email addresses are stripped from populated project, bug, comment, AI analysis, activity, non-admin `/api/users`, and non-admin analytics responses. |
| **Upload & Path Traversal Protection** | Multer memory buffer uploads check binary magic bytes (`PNG`, `JPG`, `WEBP`) and 5 MB limits; `LocalFileStorage.resolveSafePath` rejects traversal, separators, null bytes, and absolute paths with segment-aware containment; screenshots are served only via authenticated, authorized routes. |

### Verification Status & Open Security Considerations

Implemented controls are tracked separately from independent verification status. For the full engineering breakdown of how each control was analyzed, implemented, and retested, see [Code0 AI-Assisted Development & Problem Solving](#8-code0-ai-assisted-development--problem-solving). Key open items:

- **Unverified Independent Test/Build Execution:** During the latest independent Code0 retest, test execution encountered Windows `EPERM` errors creating temporary directories and the frontend build encountered an `esbuild` access-denied error. Successful test and build execution has not yet been independently confirmed.
- **Residual Bootstrap Lease Race (Mitigated via DB Unique Index, Pending Independent Retest):** Following the Code0 retest identifying a lease-expiry check-to-create race between `leaseStillValid` and `User.create()`, a MongoDB partial unique index on `isBootstrapAdmin: true` was added in `server/src/models/User.js` and mapped from `E11000` to `409` in `server/src/services/bootstrapAdminService.js` to enforce single-bootstrap-admin uniqueness at the database engine level without blocking subsequent admin-created admins. Independent re-audit of this final patch remains pending.
- **Process-Local Rate Limiting:** The default `express-rate-limit` store is in-memory and process-local rather than a shared distributed store.

---

## 7. Testing

Automated backend tests reside in `server/tests/` and run against isolated in-memory MongoDB instances (`mongodb-memory-server`) and temporary upload directories via `npm test` (`vitest run --configLoader native`).

### Test Suites

| Test File | Scope Covered |
| --- | --- |
| `server/tests/auth.test.js` | Public registration forced to `PENDING` `TESTER`, duplicate email prevention, admin approval/rejection login gates, login/logout, immediate `tokenVersion` revocation, expired/malformed/wrong-algorithm/`alg:none`/bad-signature JWT rejection, deactivated accounts. |
| `server/tests/hardening.test.js` | Concurrent registration & one-time admin provisioning, crash/duplicate-email/expired-lease/legacy-lock recovery, unauthorized role changes, CSRF (cookie, mixed cookie+Bearer, missing Origin/Referer, invalid/unequal tokens, cross-origin), malformed Bearer no cookie fallback, spoofed `Host`/`X-Forwarded-Proto` origin rejection, cookie `Max-Age` alignment, 72-byte password cap + legacy cost-10 login, multi-project analytics isolation & email minimization, pending/inactive project member rejection, IP+email login rate limiting, storage path traversal rejection. |
| `server/tests/projects.test.js` | Project creation, duplicate key rejection, member access control, archiving, and safe deletion behavior. |
| `server/tests/bugs.test.js` | Full bug lifecycle (`New -> Assigned -> In Progress -> Fixed -> Reopened -> In Progress -> Fixed -> Closed`), comments, duplicate/related bug detection, screenshot uploads, and role-specific editing permissions. |
| `server/tests/ai.test.js` | Missing `NVIDIA_API_KEY` handling, structured JSON schema validation, malformed model output rejection, non-destructive history persistence, and failure safety (original bug preserved). |
| `server/tests/security.test.js` | Cross-project IDOR read/AI blocks, invalid ObjectId handling, magic-byte spoofed image rejection, >5 MB upload rejection, and NoSQL query operator injection resilience. |
| `server/tests/spa.test.js` | Single-origin production SPA serving, direct React Router navigation, static asset serving, JSON `404` for unknown `/api/*` paths, and `503` JSON when `client/dist` is missing. |

### Independent Retest Execution Note

- `server/vitest.config.js` pins `root` to `server/` and `server/package.json` uses `vitest run --configLoader native` to avoid esbuild's default parent-directory config bundling walk (`../../../..`).
- **Important:** The latest independent Code0 security retest was **unable to execute the Vitest suite or Vite frontend build** due to Windows `EPERM` / `Access is denied` sandbox restrictions. Independent reproduction of all test suites and the production build in an unrestricted environment remains required before declaring complete independent verification.

---

## 8. Code0 AI-Assisted Development & Problem Solving

Throughout the hardening and review phases of BugTrack AI, I used **Code0** as an engineering analysis and debugging assistant to examine security boundaries, surface subtle concurrency and authentication risks, and pressure-test remediation changes. Rather than treating AI output as authoritative code, I used Code0 to inspect specific subsystems, reviewed each finding directly against the source code, implemented targeted fixes, wrote regression tests, and subjected the updated implementation to independent retesting.

### 8.1 Authentication and Registration Security

- **Problem:** In the initial implementation, `POST /api/auth/register` accepted a client-supplied `role` field and relied on a `User.countDocuments() === 0` check to bootstrap the first administrator. A malicious caller could attempt to request elevated privileges during public registration, and concurrent requests against a fresh database introduced a race condition around initial administrator creation.
- **Code0 Analysis:** Code0 reviewed `server/src/validators/authValidator.js`, `server/src/controllers/authController.js`, and `client/src/pages/RegisterPage.jsx`, highlighting the privilege-escalation risk of trusting client-provided roles and the non-atomic nature of bootstrapping an administrator inside a public signup endpoint.
- **Solution:** I split registration validation into `publicRegisterSchema` (which strips client-supplied roles) and `adminCreateUserSchema` (restricted to authenticated admin endpoints). `POST /api/auth/register` now unconditionally assigns the default `TESTER` role with `approvalStatus: 'PENDING'` and never issues a JWT until an administrator approves the account. I removed the client-side role selector from `RegisterPage.jsx` and moved initial administrator creation into a dedicated operational workflow (`server/src/services/bootstrapAdminService.js` and `server/src/utils/provisionAdmin.js`).
- **Verification:** Added regression tests in `server/tests/auth.test.js` and `server/tests/hardening.test.js` verifying that `ADMIN`, `DEVELOPER`, and unknown role payloads are ignored on public registration and that concurrent public registrations never create an administrator. Code-level remediation was confirmed during review; independent test execution remains pending (see Section 8.8).

### 8.2 Bootstrap Administrator Concurrency and Crash Recovery

- **Problem:** After separating initial administrator provisioning into `bootstrapAdminService.js`, the first lock implementation inserted a permanent unique `Counter` document (`_id: 'initialAdminBootstrapLock'`) before `User.create()`. If the Node.js process crashed after acquiring the lock and before creating the user, the lock remained in MongoDB indefinitely and blocked all future provisioning attempts. Concurrent provisioning attempts also needed deterministic conflict handling without assuming MongoDB multi-document transactions.
- **Code0 Analysis:** Code0 examined `server/src/models/Counter.js`, `server/src/services/bootstrapAdminService.js`, and `server/src/utils/provisionAdmin.js`. It flagged the permanent-lock failure mode on process crashes, emphasized atomic single-document lock acquisition and expired-lease recovery, and stressed that existing legitimate administrator accounts must never be deleted or downgraded.
- **Solution:** I extended `Counter.js` with optional lease metadata (`status`, `ownerId`, `acquiredAt`, `expiresAt`, `completedAt`, `adminId`) while preserving compatibility with sequential bug ID counters. `provisionInitialAdmin` now acquires a time-bounded `IN_PROGRESS` lease (`ownerId` UUID + TTL) via atomic `Counter.create`, atomically reclaims expired leases via `Counter.findOneAndUpdate` only when `User.exists({ role: 'ADMIN' })` is false, verifies lease ownership before creation, scopes error cleanup strictly to `{ _id, ownerId, status: 'IN_PROGRESS' }`, and marks completed locks as `COMPLETED`. I also added explicit administrative recovery (`recoverAbandonedBootstrapLock` and `npm run provision:admin -- --recover-lock [--force]`), which refuses to run if any administrator already exists.
- **Verification & Follow-Up Fix:** Regression tests covering duplicate emails, `User.create` errors, active leases, concurrent expired-lease reclamation, legacy lock recovery, and database-level uniqueness enforcement were added to `server/tests/hardening.test.js`. During an independent retest, Code0 identified a residual lease-expiry race between the `leaseStillValid` ownership check and `User.create()` if a process stalled past lease expiry while another process reclaimed the lease. To address that race at the database engine level without preventing existing administrators from creating additional `ADMIN` users via `POST /api/users`, I added an optional `isBootstrapAdmin` flag with a MongoDB partial unique index (`{ isBootstrapAdmin: 1 }`, `{ unique: true, partialFilterExpression: { isBootstrapAdmin: true } }`) in `server/src/models/User.js` and handled `E11000` cleanly as `409` in `server/src/services/bootstrapAdminService.js`. Independent retesting of this final database-level protection remains pending.

### 8.3 CSRF Protection

- **Problem:** Cookie-authenticated state-changing requests (`POST`, `PUT`, `PATCH`, `DELETE`) lacked strict CSRF protection. Two specific weaknesses emerged during review: (1) unsafe requests could proceed without `Origin` or `Referer` headers when the CSRF token check was bypassed, and (2) mere presence of an `Authorization: Bearer` header skipped cookie CSRF validation even when an authentication cookie was also attached—while malformed `Authorization` headers could fall back to cookie authentication in `authMiddleware.js`.
- **Code0 Analysis:** Code0 audited `server/src/middleware/csrfMiddleware.js`, `server/src/middleware/authMiddleware.js`, `server/src/controllers/authController.js`, and `client/src/api/client.js`, pinpointing cookie/Bearer precedence gaps and cross-origin request edge cases.
- **Solution:** I hardened `csrfMiddleware.js` so that `Sec-Fetch-Site: cross-site` is rejected on unsafe methods, and any unsafe request carrying a `token` auth cookie unconditionally requires both a trusted `Origin` or `Referer` header and a `crypto.timingSafeEqual` match between the `csrf_token` cookie and `X-CSRF-Token` header—even when an `Authorization` header is also present. In `authMiddleware.js`, I enforced strict `/^Bearer\s+([^\s]+)$/` parsing whenever `req.headers.authorization` is defined, returning `401` immediately with zero cookie fallback. On the frontend, I updated the Axios request interceptor in `client/src/api/client.js` to fetch `/api/auth/csrf` before mutating requests whenever the `csrf_token` cookie is absent.
- **Verification:** Added targeted tests in `server/tests/hardening.test.js` covering cookie + valid CSRF + trusted `Origin`/`Referer`, missing/mismatched/unequal-length CSRF tokens, missing `Origin` and `Referer`, cookie + malformed Bearer header, cookie + valid Bearer without CSRF, Bearer-only API requests, and cross-origin/null-origin/cross-site rejections. Code-level logic was confirmed on retest; independent test execution remains pending (see Section 8.8).

### 8.4 Trusted Origin and Host Header Security

- **Problem:** Both CORS configuration in `server/src/app.js` and origin checks in `server/src/middleware/csrfMiddleware.js` dynamically appended `${req.protocol}://${req.get('host')}` into the allowed-origin set. Because `Host` and `X-Forwarded-Proto` can be attacker-influenced when not strictly constrained, dynamic derivation risked origin spoofing.
- **Code0 Analysis:** Code0 reviewed the Express CORS callback, `getAllowedOrigins`, and `render.yaml`, recommending that trusted origins come strictly from deployment configuration rather than untrusted request headers.
- **Solution:** I replaced dynamic host/protocol construction with a single shared `getTrustedOrigins()` policy in `server/src/middleware/csrfMiddleware.js`, used by both `createCsrfProtection` and Express `cors(...)` in `server/src/app.js`. Allowed origins are normalized with `new URL(...)` (`http:`/`https:` only) strictly from configured `CLIENT_URL`, `TRUSTED_ORIGINS`, and Render's `RENDER_EXTERNAL_URL` (plus the configured loopback port in non-production environments). Neither `req.get('host')` nor `X-Forwarded-Proto` ever expands the trusted-origin set. I also added `CLIENT_URL` (`sync: false`) to `render.yaml`.
- **Verification:** Added regression tests in `server/tests/hardening.test.js` confirming that configured production origins succeed while attacker-controlled `Host` headers, spoofed `X-Forwarded-Proto` downgrades, and unconfigured origins are rejected by both CSRF and CORS. Code-level alignment was verified on retest; independent test execution remains pending.

### 8.5 JWT and Session Security

- **Problem:** JWT verification did not explicitly pin accepted algorithms, issuer, or audience, nor validate `sub` ObjectId structure before querying MongoDB. In addition, logging out cleared cookies without revoking active tokens, and auth cookie `maxAge` was hardcoded rather than aligned with `JWT_EXPIRES_IN`.
- **Code0 Analysis:** Code0 reviewed token signing, `server/src/middleware/authMiddleware.js`, `server/src/controllers/authController.js`, and `server/src/controllers/userController.js`, identifying the need for explicit claim constraints, token revocation, and consistent cookie expiration.
- **Solution:** I centralized JWT signing and verification in `server/src/utils/jwt.js`, explicitly constraining verification to `HS256`, `issuer: 'bugtrack-ai'`, and `audience: 'bugtrack-ai-client'`, and validating `sub` (MongoDB ObjectId), integer `tv >= 0`, and numeric `exp`. I added `tokenVersion` to `server/src/models/User.js` so `authMiddleware.js` checks `payload.tv === user.tokenVersion` against the current database record on every request. Verified revocation triggers in code: `POST /api/auth/logout` (`authController.js`) increments `tokenVersion`; in `userController.js`, changing a user's `role`, setting `isActive: false` (administrators are blocked from deactivating their own account), or setting `approvalStatus: 'REJECTED'` each increment `tokenVersion` before saving. I also added `parseExpiryToMs()` in `jwt.js` to keep `token` and `csrf_token` cookie `maxAge` aligned with `JWT_EXPIRES_IN`.
- **Verification:** Added tests in `server/tests/auth.test.js` and `server/tests/hardening.test.js` covering `HS512`, `alg:none`, bad signatures, malformed `sub`, expired tokens, post-logout token replay, deactivated account blocking, and `Max-Age` alignment. Independent execution remains pending.

### 8.6 Rate Limiting and Data Access Security

- **Problem:** Authentication endpoints relied solely on a broad IP-level rate limiter without targeted per-account failed-login throttling; project membership assignment did not verify `isActive` and `approvalStatus === 'APPROVED'`; non-admin analytics queries contained an `$or` fallback that risked surfacing counts from unrelated projects; and populated user references exposed colleague email addresses unnecessarily across bug, project, comment, AI, and analytics responses.
- **Code0 Analysis:** Code0 reviewed `server/src/middleware/rateLimitMiddleware.js`, `projectController.js`, `bugController.js`, `commentController.js`, `aiController.js`, `userController.js`, `analyticsController.js`, and `bugService.js`, pointing out brute-force gaps, cross-project scope risks, and unnecessary PII exposure.
- **Solution:**
  - Added `loginRateLimiter` in `rateLimitMiddleware.js` keyed by `${req.ip}:${normalizedEmail}` (`skipSuccessfulRequests: true`), throttling credential stuffing without enabling remote cross-IP account lockout. Note that the default `express-rate-limit` store is **in-memory and process-local**, not a shared distributed store; horizontal multi-instance scaling requires an external store such as Redis.
  - Enforced `{ isActive: true, approvalStatus: 'APPROVED' }` validation for project members in `projectController.js` and for developer assignment in `bugService.js`.
  - Restricted non-admin `buildScopeFilters` in `analyticsController.js` strictly to `{ project: { $in: accessibleProjectIds } }`.
  - Minimized populated user projections across controllers, services, and non-admin `/api/users` and analytics endpoints so colleague emails are omitted for non-administrators (and updated `ProjectDetailPage.jsx` and `AnalyticsPage.jsx` to render emails conditionally).
- **Verification:** Added multi-project analytics isolation, email minimization, pending/inactive project member rejection, and IP+email login throttling tests in `server/tests/hardening.test.js`. Independent execution remains pending.

### 8.7 File Storage Security

- **Problem:** `LocalFileStorage.resolveSafePath` in `server/src/utils/storage.js` relied on `path.basename` and a string-prefix `startsWith` check rather than explicitly rejecting traversal patterns, separators, null bytes, or sibling-directory prefix collisions.
- **Code0 Analysis:** Code0 inspected `server/src/utils/storage.js` and the protected screenshot route `GET /api/bugs/:id/screenshots/:screenshotId` in `server/src/controllers/bugController.js`.
- **Solution:** I hardened `resolveSafePath` to reject non-strings, null bytes, absolute paths, path separators (`/` and `\`), `..` segments, and disallowed characters, followed by segment-aware containment checks using `path.relative` and `resolvedBase + path.sep`. Private screenshot retrieval continues to require JWT authentication and bug/project authorization (`assertBugAccess`) in `bugController.js`, and uploads remain validated by binary magic bytes (`PNG`, `JPG`, `WEBP`) and 5 MB limits in `uploadMiddleware.js`.
- **Verification:** Added traversal, separator, null-byte, and absolute-path unit assertions in `server/tests/hardening.test.js`, complementing upload spoofing and cross-project screenshot access tests in `server/tests/security.test.js`. Independent execution remains pending.

### 8.8 Testing and Windows Environment Issues

- **Problem:** During independent verification on Windows, Vitest failed prior to running tests with `Cannot read directory "../../../..": Access is denied.`, and frontend build execution encountered filesystem permission failures—making automated test signals unavailable inside restricted environments.
- **Code0 Analysis:** Code0 inspected `server/vitest.config.js`, `server/package.json`, and the installed Node (`v24.18.1`), Vitest (`3.2.7`), Vite (`7.3.8`), and esbuild (`0.28.2`) toolchain, tracing the upward parent-directory walk to esbuild's config bundling behavior under restricted Windows filesystem access.
- **Attempted Fix:** Without weakening Windows security or execution policies globally, I pinned `root: __dirname` explicitly in `server/vitest.config.js` and switched `server/package.json`'s `"test"` script to `vitest run --configLoader native` so pure-ESM config files load via Node's native ESM loader.
- **Verification Status:** **Unconfirmed independently.** In the latest independent retest, running tests still encountered Windows `EPERM` errors when creating temporary directories, and running the frontend build still encountered an `esbuild` access-denied error. Accordingly, successful automated test execution and frontend production builds have **not yet been independently confirmed** and must be verified in an unrestricted runner environment.

### 8.9 Code0 Development Workflow

```mermaid
flowchart LR
    P["Problem Identification"] --> A["Code0 Analysis"]
    A --> R["Root Cause Investigation"]
    R --> I["Implementation"]
    I --> T["Test Cases"]
    T --> V["Independent Retest"]
    V --> D["Documentation"]
```

| Stage | How It Worked in BugTrack AI |
| --- | --- |
| **1. Problem Identification** | Flagged candidate risk areas across auth, provisioning, CSRF, CORS, storage, analytics, and test tooling. |
| **2. Code0 Analysis** | Used Code0 to inspect controllers, middleware, models, and configs for subtle security flaws and edge cases. |
| **3. Root Cause Investigation** | Verified every Code0 finding manually in source code to separate confirmed defects from design tradeoffs. |
| **4. Implementation** | Authored targeted, architecture-preserving fixes across Express middleware, Mongoose models, services, and Axios interceptors. |
| **5. Test Cases** | Added negative and concurrency regression tests in `server/tests/hardening.test.js` and `server/tests/auth.test.js`. |
| **6. Independent Retest** | Re-audited modified files with Code0, uncovering the residual bootstrap lease-expiry race and environment execution blockers. |
| **7. Documentation** | Recorded verified fixes, open issues, and unconfirmed test execution transparently in `README.md`. |

Code0 served strictly as an engineering analysis and debugging assistant; all architectural tradeoffs, implementation decisions, and code changes were reviewed and owned directly as part of the development process.

### 8.10 Engineering Lessons Learned

- **Never trust client-supplied authorization roles:** Public endpoints must enforce least-privilege defaults server-side regardless of UI constraints.
- **Concurrency control must account for crashes and lease expiration:** A naive unique lock prevents simultaneous execution but breaks on crash recovery, while lease-based recovery introduces check-to-use timing windows that must be explicitly addressed or documented.
- **Cookie authentication requires layered CSRF defense:** `SameSite=Lax` and CORS are not sufficient on their own; cookie-authenticated mutations need origin verification, timing-safe CSRF tokens, and strict separation from `Authorization` header parsing.
- **Trusted origins must come from configuration, not arbitrary request headers:** Deriving allowed origins from `Host` or `X-Forwarded-Proto` undermines both CORS and CSRF boundaries.
- **JWT validation must include strict claims and live account state:** Pinning `HS256`, `iss`, and `aud` protects token integrity, while checking `tokenVersion`, `isActive`, and `approvalStatus` against MongoDB enforces timely revocation.
- **Tests must actually execute before reporting a pass:** Environment-specific `EPERM` or bundler permission errors invalidate assumptions of passing coverage until reproduced cleanly.
- **Security improvements require independent retesting:** A second audit pass caught real residual issues—cookie/Bearer CSRF precedence, dynamic `Host` origin trust, and the bootstrap lease-expiry race—that the first remediation pass missed.

---

## 9. AI Integration and Known Limitations

### NVIDIA NIM Integration Architecture

BugTrack AI connects to NVIDIA NIM's OpenAI-compatible Chat Completions endpoint (`https://integrate.api.nvidia.com/v1`) via the official `openai` Node SDK (`server/src/services/ai/nvidiaClient.js`), configured for model `nvidia/nemotron-3.5-super-vl-120b-a12b`:

1. **Evidence Packaging (`bugAnalysisPrompt.js`):** Collects structured bug details, environment metadata, console logs, API errors, recent comments, candidate duplicate bugs, and validated screenshot data URIs inside explicit untrusted-data delimiters to reduce prompt-injection risk.
2. **Inference & Concurrency Control (`bugAnalysisService.js`):** Disables chain-of-thought reasoning output (`chat_template_kwargs: { enable_thinking: false }`), prevents overlapping analyses on the same bug with an in-flight lock, and maps timeouts, rate limits, and provider failures to clean user-facing errors without exposing secrets or stack traces.
3. **Strict Schema Validation (`aiResponseParser.js`):** Parses and validates JSON output with Zod (`summary`, `category`, `severity`, `priority`, `confidence`, `observations`, `possibleRootCauses`, `suspectedAreas`, `debuggingSteps`, `suggestedFixes`, `missingInformation`, `duplicateIndicators`, `needsHumanReview`). Invalid model output is recorded as a failed analysis rather than silently accepted.
4. **Non-Destructive Persistence (`AIAnalysis` model):** Every analysis run is stored separately from the `Bug` record, preserving full historical investigations while never modifying or risking loss of the underlying bug report.

### Known AI & Platform Limitations

- **NVIDIA Multimodal Screenshot Inference (`503` Upstream Error):** During prior live integration checks against `https://integrate.api.nvidia.com/v1`, text-only inference with `nvidia/nemotron-3.5-super-vl-120b-a12b` succeeded, whereas multimodal requests containing `image_url` data URIs returned an upstream NVIDIA `503 content safety screening is temporarily unavailable` error. BugTrack AI handles this transparently by retrying with text-only evidence, recording `includedScreenshots: 0`, and displaying an explicit warning banner in the UI. Reliable live visual screenshot inference is **not** claimed until the upstream provider resolves this error and a multimodal test succeeds.
- **Non-Streaming Structured Output:** Analysis uses non-streaming JSON completions so the full payload can be Zod-validated before saving.
- **Ephemeral Local Disk Uploads:** Screenshots stored under `server/uploads` do not persist across container restarts on ephemeral cloud hosts without a persistent disk or external object storage (S3/R2).

---

## 10. Application Screenshots

All screenshots below were captured from the running BugTrack AI application using local development seed data (no secrets, API keys, or real personal credentials shown).

| View | Screenshot |
| --- | --- |
| **Login Page** | ![Login Page](docs/screenshots/login.png) |
| **Main Dashboard** | ![Main Dashboard](docs/screenshots/dashboard.png) |
| **Project Listing** | ![Project Listing](docs/screenshots/projects.png) |
| **Bug Listing** | ![Bug Listing](docs/screenshots/bugs-list.png) |
| **Create Bug Form** | ![Create Bug Form](docs/screenshots/create-bug.png) |
| **Bug Detail Page** | ![Bug Detail Page](docs/screenshots/bug-detail.png) |
| **AI Investigation Panel** | ![AI Investigation Section](docs/screenshots/ai-investigation.png) |
| **Developer Assigned Bugs** | ![Developer Assigned Bugs](docs/screenshots/developer-assigned.png) |
| **Analytics Dashboard** | ![Analytics Dashboard](docs/screenshots/analytics.png) |

---

## 11. Deployment (Render)

BugTrack AI is configured for single-service deployment via [`render.yaml`](render.yaml):

| Setting | Value |
| --- | --- |
| **Service Type / Runtime** | Render Web Service (`node`) |
| **Root Directory** | `.` (repository root) |
| **Build Command** | `npm run render:build` (`npm --prefix server install --omit=dev && npm --prefix client install --include=dev && npm run build`) |
| **Start Command** | `npm start` (`node scripts/start-prod.js`, launches `server/src/server.js` with `NODE_ENV=production`) |
| **Health Check Path** | `/api/health` |

### Required Render Environment Variables

Configure these variables in the Render dashboard (values marked `sync: false` in `render.yaml` are never committed to Git):

- `NODE_ENV=production`
- `TRUST_PROXY=1`
- `CLIENT_URL` — optional explicit frontend origin(s), comma-separated (Render also injects `RENDER_EXTERNAL_URL` automatically, which `getTrustedOrigins()` trusts)
- `MONGODB_URI` — MongoDB Atlas connection string
- `JWT_SECRET` — auto-generated or strong 32+ character secret
- `JWT_EXPIRES_IN=7d`
- `NVIDIA_API_KEY` — NVIDIA NIM API key
- `NVIDIA_BASE_URL=https://integrate.api.nvidia.com/v1`
- `NVIDIA_MODEL=nvidia/nemotron-3.5-super-vl-120b-a12b`
- `NVIDIA_TIMEOUT_MS=90000`
- `MAX_FILE_SIZE_MB=5`
- `MAX_SCREENSHOTS_PER_BUG=5`

### Production Storage Note

By default, screenshots are written to `server/uploads` via `LocalFileStorage`. Because Render Web Service filesystems are ephemeral across deploys and restarts, production deployments should either mount a Render Persistent Disk mapped to `UPLOAD_DIR` or swap `server/src/utils/storage.js` to an S3/Cloudflare R2 adapter.

---

## 12. API and Database Reference

### Database Collections (`server/src/models/`)

| Collection | Primary Fields & Indexes |
| --- | --- |
| `users` | `name`, `email` (unique), `password` (bcrypt, `select: false`), `role`, `avatar`, `isActive`, `approvalStatus`, `approvedBy`, `approvedAt`, `tokenVersion` |
| `projects` | `name`, `description`, `projectKey` (unique uppercase), `members[]` (indexed), `createdBy`, `status` (`ACTIVE \| ARCHIVED`) |
| `bugs` | `bugId` (unique), `title`, `description`, `project`, `affectedModule`, `reproductionSteps`, `expectedResult`, `actualResult`, `severity`, `priority`, `status`, `reportedBy`, `assignedTo`, `screenshots[]`, `browser`, `operatingSystem`, `environment`, `consoleLogs`, `apiErrorDetails`, `resolutionNotes`, `verifiedBy`, `statusHistory[]`, text & compound indexes |
| `comments` | `bug` (indexed), `author`, `message`, timestamps |
| `aianalyses` | `bug` (indexed), `model`, `analysis`, `requestedBy`, `analysisStatus`, `errorMessage`, `warningMessage`, `includedScreenshots`, `createdAt` |
| `activities` | `actor`, `bug`, `project`, `action`, `description`, `createdAt` (indexed) |
| `counters` | `_id`, `seq` (atomic `BUG-1001` counter and bootstrap admin lock metadata: `status`, `ownerId`, `acquiredAt`, `expiresAt`, `completedAt`, `adminId`) |

### REST API Endpoints (`server/src/routes/`)

| Domain | Endpoints |
| --- | --- |
| **Health** | `GET /api/health` |
| **Auth** | `GET /api/auth/csrf`, `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`, `PATCH /api/auth/me`, `POST /api/auth/logout` |
| **Users** | `GET /api/users`, `POST /api/users` (Admin), `PATCH /api/users/:id` (Admin) |
| **Projects** | `GET /api/projects`, `POST /api/projects` (Admin), `GET /api/projects/:id`, `PATCH /api/projects/:id` (Admin), `DELETE /api/projects/:id` (Admin) |
| **Bugs** | `GET /api/bugs`, `POST /api/bugs` (Tester/Admin), `GET /api/bugs/:id`, `PATCH /api/bugs/:id`, `PATCH /api/bugs/:id/status`, `PATCH /api/bugs/:id/assign` (Admin), `DELETE /api/bugs/:id` (Admin), `GET /api/bugs/:id/screenshots/:screenshotId`, `GET /api/bugs/:id/related` |
| **AI** | `POST /api/bugs/:id/analyze`, `GET /api/bugs/:id/analyses`, `GET /api/analyses`, `GET /api/analyses/:analysisId` |
| **Comments** | `GET /api/bugs/:id/comments`, `POST /api/bugs/:id/comments` |
| **Analytics** | `GET /api/analytics/dashboard`, `GET /api/analytics/bugs`, `GET /api/analytics/developers` |

---

## 13. Assessment Notes and Reflections

### Key Engineering Decisions

- **Single-Origin Modular Monolith:** Serving `client/dist` directly from Express simplifies deployment (`render.yaml`), avoids cross-origin cookie friction, and keeps routing, authentication, and error handling cohesive.
- **Separation of AI History from Core Bug Data:** Persisting AI results in `AIAnalysis` guarantees provider failures, timeouts, or schema errors never corrupt or lose bug reports, and preserves historical runs after re-analysis.
- **Backend-First Authorization & Lifecycle State Machine:** UI controls mirror permissions for usability, while all role checks, project membership boundaries, and status transitions are enforced on the Express backend.

### Challenges Encountered

- **Windows DNS SRV Resolution for MongoDB Atlas:** Node's c-ares resolver returned `querySrv ECONNREFUSED` on local Windows DNS setups; resolved via DNS server fallback configuration in `server/src/config/database.js`.
- **NVIDIA Upstream Image Safety Screening (`503`):** Required building a transparent text-only fallback and explicit UI warning state rather than silently failing or fabricating multimodal results.
- **Security & Environment Tradeoffs:** Detailed in [Code0 AI-Assisted Development & Problem Solving](#8-code0-ai-assisted-development--problem-solving), including CSRF/Bearer precedence, configuration-driven origins, bootstrap lease concurrency, and Windows sandbox `EPERM` runner constraints.

### Testing Strategy

- Uses Vitest + Supertest against real Express middleware and `mongodb-memory-server` rather than mocking away Mongoose models or auth layers.
- Covers happy-path workflows alongside negative security tests (RBAC bypass, IDOR, CSRF, spoofed `Host`/`X-Forwarded-Proto`, JWT tampering, magic-byte upload spoofing, rate limiting, and path traversal).

### Future Improvements

- Complete an independent retest of the final `isBootstrapAdmin` partial unique index fix and execute the full test suite and frontend build in an unrestricted CI runner environment.
- Add a Redis-backed rate-limit store for multi-instance horizontal scaling.
- Implement an S3 / Cloudflare R2 `FileStorage` adapter for durable cloud screenshot storage.
- Re-verify live multimodal screenshot analysis once NVIDIA NIM's upstream image content safety screening service is consistently available.
- Reproduce and automate the full test suite and production build inside an unrestricted CI runner environment, plus add end-to-end browser tests.
