# BugTrack AI

BugTrack AI is an AI-assisted bug tracking and investigation platform designed to help software teams report, prioritize, investigate and resolve application issues through structured workflows and AI-supported technical analysis.

![Node.js](https://img.shields.io/badge/Node.js-20%2B-339933?style=flat-square&logo=node.js&logoColor=white)
![React](https://img.shields.io/badge/React-18-61DAFB?style=flat-square&logo=react&logoColor=black)
![Express](https://img.shields.io/badge/Express-4-000000?style=flat-square&logo=express&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-Atlas-47A248?style=flat-square&logo=mongodb&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)

---

## Table of Contents

1. [Problem Statement](#1-problem-statement)
2. [Project Objective](#2-project-objective)
3. [Main Features](#3-main-features)
4. [User Roles](#4-user-roles)
5. [AI-Powered Investigation Capabilities](#5-ai-powered-investigation-capabilities)
6. [Technology Stack](#6-technology-stack)
7. [Architecture Overview](#7-architecture-overview)
8. [Project Folder Structure](#8-project-folder-structure)
9. [Application Workflow](#9-application-workflow)
10. [Database Design Overview](#10-database-design-overview)
11. [API Overview](#11-api-overview)
12. [Environment Configuration](#12-environment-configuration)
13. [Installation Instructions](#13-installation-instructions)
14. [Local Development Instructions](#14-local-development-instructions)
15. [Production Build Instructions](#15-production-build-instructions)
16. [Testing Instructions](#16-testing-instructions)
17. [Screenshots](#17-screenshots)
18. [Known Limitations](#18-known-limitations)
19. [Security Considerations](#19-security-considerations)
20. [AI Development Experience](#20-ai-development-experience)

---

## 1. Problem Statement

Software teams frequently deal with fragmented bug reports that lack structured reproduction steps, console errors, API payloads, or consistent triage priority. Developers spend significant time clarifying basic context before isolating root causes, while QA testers lack enforceable verification gates between fixes and issue closure.

## 2. Project Objective

BugTrack AI centralizes defect evidence and workflow accountability so engineering and QA teams can answer five operational questions consistently:

1. What failed and under what environment conditions?
2. What technical causes are plausible based on the supplied evidence?
3. Which application component or module should be inspected first?
4. What severity and priority are warranted by user impact?
5. What concrete debugging steps should the assigned developer execute next?

## 3. Main Features

- **Admin-Verified Onboarding & Authentication:** bcrypt password hashing, JWT authentication, and administrator approval gates for public registrations (`PENDING -> APPROVED | REJECTED`).
- **Role-Based Access Control (RBAC):** Backend-enforced permissions for `ADMIN`, `DEVELOPER`, and `TESTER` roles with project membership boundaries.
- **Project Management:** Project creation with unique uppercase keys, member assignment, archiving, and project-scoped bug tracking.
- **Structured Bug Reporting & Editing:** Atomic backend bug IDs (`BUG-1001`, `BUG-1002`, ...), reproduction steps, expected vs. actual behavior, environment metadata, console logs, API error details, and role-scoped editing.
- **Protected Screenshot Uploads:** Multi-image upload (PNG, JPG, WEBP) validated via binary magic-byte signatures and served exclusively through authenticated endpoints.
- **Enforced Bug Lifecycle:** State machine (`New -> Assigned -> In Progress -> Fixed -> Closed`, plus `Reopened`) with status history and immutable activity audit logs.
- **AI Investigation Engine:** NVIDIA NIM (`nvidia/nemotron-3.5-super-vl-120b-a12b`) integration producing strict Zod-validated JSON investigation reports with non-destructive analysis history.
- **Duplicate / Related Bug Detection:** Token similarity matching across titles, descriptions, projects, and modules without automatic merging.
- **Real-Time Analytics Dashboard:** MongoDB aggregation pipelines powering 8 KPI cards and 5 Recharts visualizations.
- **Light & Dark Theme UI:** Persistent theme switching, accessible keyboard-dismissible modals, responsive layouts, and single-origin production serving.

## 4. User Roles

| Role | Responsibilities & Permissions |
| --- | --- |
| **Admin** | Approve/reject new user registrations, manage team roles and active status, create/edit/archive projects, assign developers, override bug severity and priority, edit/delete bugs, review AI investigations, and view workspace analytics. |
| **Developer** | Access assigned projects and bugs, inspect logs and screenshots, run AI investigations, add comments, transition assigned bugs (`Assigned/Reopened -> In Progress -> Fixed`), and update resolution notes. |
| **Tester** | Report bugs with logs and screenshots in assigned active projects, edit own bug details, run AI investigations, add comments, verify developer fixes (`Fixed -> Closed`), or reopen unresolved defects (`Fixed/Closed -> Reopened`). |

### Development Seed Accounts

Running `npm run seed` populates 4 sample team accounts (development/demo use only; all use password `Password123!`), 3 projects, and 6 sample bugs:

| Role | Name | Email | Password |
| --- | --- | --- | --- |
| Admin | Anish Kumar | `admin@bugtrack.dev` | `Password123!` |
| Developer | Suraj Verma | `suraj.dev@bugtrack.dev` | `Password123!` |
| Developer | Sunny Sharma | `sunny.dev@bugtrack.dev` | `Password123!` |
| Tester | Priya Nair | `priya.qa@bugtrack.dev` | `Password123!` |

## 5. AI-Powered Investigation Capabilities

BugTrack AI integrates the NVIDIA NIM OpenAI-compatible Chat Completions endpoint (`https://integrate.api.nvidia.com/v1`) using model `nvidia/nemotron-3.5-super-vl-120b-a12b`:

- Sends structured bug evidence (title, description, reproduction steps, expected/actual results, console logs, API error details, environment details, recent comments, candidate related bugs, and validated screenshot data URIs).
- Isolates all user-supplied fields inside explicit untrusted-data boundaries to resist prompt injection.
- Disables reasoning output (`chat_template_kwargs: { enable_thinking: false }`) so only structured engineering output is stored.
- Validates model JSON strictly against a Zod schema (`server/src/services/ai/aiResponseParser.js`) containing `summary`, `category`, `severity`, `priority`, `confidence`, `observations`, `possibleRootCauses`, `suspectedAreas`, `debuggingSteps`, `suggestedFixes`, `missingInformation`, `duplicateIndicators`, and `needsHumanReview`.
- Preserves every analysis run in a separate `AIAnalysis` collection (non-destructive history) and prevents duplicate concurrent requests with an in-flight lock.
- Treats all AI findings strictly as unverified recommendations; AI never modifies bug status or severity automatically.

## 6. Technology Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | React 18, Vite 6, Tailwind CSS 3, React Router 7, TanStack Query 5, Axios, Recharts, Lucide React, React Hook Form, Zod |
| **Backend** | Node.js 20+ (ESM), Express 4, MongoDB, Mongoose 8, JWT (`jsonwebtoken`), `bcryptjs`, Multer 2, Zod, Helmet, CORS, `express-rate-limit` |
| **AI Integration** | OpenAI SDK (`openai`) targeting NVIDIA NIM (`nvidia/nemotron-3.5-super-vl-120b-a12b`) |
| **Testing** | Vitest, Supertest, `mongodb-memory-server` |
| **Deployment** | Single-root Node Web Service (`render.yaml`) |

## 7. Architecture Overview

BugTrack AI follows a **single-origin modular monolith** architecture:

- **React Frontend (`client/`):** Built with Vite into `client/dist`. Communicates with the backend via `/api` on the same origin, manages session state through `AuthContext` with automatic 401 session cleanup and TanStack Query cache clearing on account switch/logout.
- **Express Backend (`server/`):** Layered into routes, Zod validators, middleware, thin HTTP controllers, and business services. In production (`NODE_ENV=production`), Express serves static frontend bundles from `client/dist`, handles SPA fallback for React Router routes, and enforces JSON `404` responses for unknown `/api/*` paths.
- **MongoDB Database:** Mongoose models with relational references, composite indexes, text indexes for related-bug lookup, and an atomic `Counter` collection for sequential `BUG-1001` IDs.
- **Screenshot Handling:** Stored through a storage abstraction (`server/src/utils/storage.js`), validated by magic-byte headers before disk write, and streamed only to authenticated users authorized to view the parent bug (`GET /api/bugs/:id/screenshots/:screenshotId`).
- **AI Service Layer (`server/src/services/ai/`):** Encapsulates NVIDIA client configuration, prompt construction, strict JSON parsing, timeout/rate-limit error mapping, and transparent text-only fallback when upstream image screening is unavailable.

## 8. Project Folder Structure

```text
BugTrack-AI/
├── client/
│   ├── src/
│   │   ├── api/            # Axios instance, interceptors, endpoint wrappers
│   │   ├── components/     # Layout, modals, badges, ThemeToggle, charts, AIInvestigationPanel
│   │   ├── context/        # AuthContext and ThemeContext
│   │   ├── pages/          # Login, Register, Dashboard, Projects, Bugs, Detail, AI, Analytics, Team, Settings
│   │   └── utils/          # Date and status/severity badge formatters
│   ├── dist/               # Production Vite build output (gitignored)
│   ├── package.json
│   └── vite.config.js
├── server/
│   ├── src/
│   │   ├── config/         # Root .env loader, MongoDB Atlas connector, NVIDIA config
│   │   ├── controllers/    # Auth, Users, Projects, Bugs, Comments, AI, Analytics
│   │   ├── middleware/     # JWT auth, RBAC, Multer uploads, rate limiters, error handler
│   │   ├── models/         # User, Project, Bug, Comment, AIAnalysis, Activity, Counter
│   │   ├── routes/         # Express routers mounted under /api
│   │   ├── services/       # Bug lifecycle, duplicate matching, activity log, NVIDIA AI pipeline
│   │   ├── utils/          # ApiError, asyncHandler, bug ID generator, storage, seed script
│   │   └── validators/     # Zod schemas
│   ├── tests/              # Vitest + Supertest automated test suites
│   ├── uploads/            # Local screenshot directory (gitignored except .gitkeep)
│   └── package.json
├── docs/
│   └── screenshots/        # Verified application screenshots
├── scripts/
│   ├── dev.js              # Concurrent backend + frontend dev runner
│   └── start-prod.js       # Cross-platform production server launcher
├── .env                    # Single global root environment file (gitignored)
├── .gitignore
├── package.json
├── package-lock.json
├── render.yaml             # Single Render Web Service blueprint
└── README.md
```

## 9. Application Workflow

1. **Onboarding:** A new user registers on `/register`. The account is saved as `PENDING` until an Admin approves or rejects the request under **Team & Requests** (`/team`).
2. **Bug Reporting:** A Tester or Admin reports a bug with reproduction steps, logs, API errors, and optional screenshots (`/bugs/new`).
3. **AI Investigation:** Authorized team members run **AI Investigation** on the bug detail page to generate structured root cause hypotheses and debugging steps.
4. **Admin Triage & Assignment:** Admin reviews severity/priority and assigns a Developer, moving status from `New` to `Assigned`.
5. **Developer Investigation & Fix:** The assigned Developer moves the bug to `In Progress`, adds investigation comments, implements the fix, and marks it `Fixed` with resolution notes.
6. **QA Verification:** The Tester verifies the fix and transitions the bug to `Closed`, or reopens it (`Reopened`) with verification notes if the defect persists.

## 10. Database Design Overview

| Collection | Key Fields & Indexing |
| --- | --- |
| `users` | `name`, `email` (unique), `password` (bcrypt, `select: false`), `role`, `isActive`, `approvalStatus`, `approvedBy`, `approvedAt` |
| `projects` | `name`, `description`, `projectKey` (unique uppercase), `members[]` (indexed), `createdBy`, `status` (`ACTIVE \| ARCHIVED`) |
| `bugs` | `bugId` (unique), `title`, `description`, `project`, `affectedModule`, `reproductionSteps`, `expectedResult`, `actualResult`, `severity`, `priority`, `status`, `reportedBy`, `assignedTo`, `screenshots[]`, `consoleLogs`, `apiErrorDetails`, `resolutionNotes`, `verifiedBy`, `statusHistory[]`, text & compound indexes |
| `comments` | `bug` (indexed), `author`, `message`, timestamps |
| `aianalyses` | `bug` (indexed), `model`, `analysis`, `requestedBy`, `analysisStatus`, `errorMessage`, `warningMessage`, `includedScreenshots`, `createdAt` |
| `activities` | `actor`, `bug`, `project`, `action`, `description`, `createdAt` (indexed) |
| `counters` | `_id`, `seq` (atomic sequence counter for `BUG-1001` generation) |

## 11. API Overview

| Domain | Endpoints |
| --- | --- |
| **Health** | `GET /api/health` |
| **Authentication** | `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`, `PATCH /api/auth/me`, `POST /api/auth/logout` |
| **Users (Admin)** | `GET /api/users`, `POST /api/users`, `PATCH /api/users/:id` |
| **Projects** | `GET /api/projects`, `POST /api/projects`, `GET /api/projects/:id`, `PATCH /api/projects/:id`, `DELETE /api/projects/:id` |
| **Bugs** | `GET /api/bugs`, `POST /api/bugs`, `GET /api/bugs/:id`, `PATCH /api/bugs/:id`, `PATCH /api/bugs/:id/status`, `PATCH /api/bugs/:id/assign`, `DELETE /api/bugs/:id`, `GET /api/bugs/:id/screenshots/:screenshotId`, `GET /api/bugs/:id/related` |
| **AI Investigation** | `POST /api/bugs/:id/analyze`, `GET /api/bugs/:id/analyses`, `GET /api/analyses`, `GET /api/analyses/:analysisId` |
| **Comments** | `GET /api/bugs/:id/comments`, `POST /api/bugs/:id/comments` |
| **Analytics** | `GET /api/analytics/dashboard`, `GET /api/analytics/bugs`, `GET /api/analytics/developers` |

## 12. Environment Configuration

BugTrack AI uses a single global `.env` file in the repository root (excluded from Git via `.gitignore`). Create `.env` with the following keys:

```env
PORT=5000
NODE_ENV=development
CLIENT_URL=http://localhost:5173
MONGODB_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/bugtrack_ai?retryWrites=true&w=majority
JWT_SECRET=<minimum-32-character-random-secret>
JWT_EXPIRES_IN=7d
NVIDIA_API_KEY=<your-nvidia-nim-api-key>
NVIDIA_BASE_URL=https://integrate.api.nvidia.com/v1
NVIDIA_MODEL=nvidia/nemotron-3.5-super-vl-120b-a12b
NVIDIA_TIMEOUT_MS=90000
MAX_FILE_SIZE_MB=5
MAX_SCREENSHOTS_PER_BUG=5
UPLOAD_DIR=uploads
```

## 13. Installation Instructions

Prerequisites: Node.js 20+, npm 10+, MongoDB (local or Atlas), and an NVIDIA NIM API key for live AI investigations.

```bash
npm run install:all
```

Optional development seed:

```bash
npm run seed
```

## 14. Local Development Instructions

Start both the Express API (`http://localhost:5000`) and Vite dev server (`http://localhost:5173`) concurrently:

```bash
npm run dev
```

Or run them separately:

```bash
npm run dev:server
npm run dev:client
```

## 15. Production Build Instructions

Build the React frontend into `client/dist` and start the unified single-origin production server on port `5000`:

```bash
npm run render:build
npm start
```

Verify health at `http://localhost:5000/api/health`. For single-service Render deployment, connect this root repository using `render.yaml` (`buildCommand: npm run render:build`, `startCommand: npm start`, `healthCheckPath: /api/health`).

## 16. Testing Instructions

Run the complete automated backend test suite (Vitest + Supertest + `mongodb-memory-server`):

```bash
npm test
```

Current automated coverage: **6 test files, 19 tests** covering authentication & admin approval (`auth.test.js`), project CRUD & archiving (`projects.test.js`), bug lifecycle & editing permissions (`bugs.test.js`), AI schema validation & failure modes (`ai.test.js`), security controls (`security.test.js`), and single-origin production SPA routing (`spa.test.js`).

## 17. Screenshots

All screenshots below were captured directly from the running production build (`http://localhost:5000`) using seeded demo accounts.

### Login Page
![Login Page](docs/screenshots/login.png)

### Main Dashboard
![Main Dashboard](docs/screenshots/dashboard.png)

### Project Listing
![Project Listing](docs/screenshots/projects.png)

### Bug Listing
![Bug Listing](docs/screenshots/bugs-list.png)

### Create Bug Form
![Create Bug Form](docs/screenshots/create-bug.png)

### Bug Detail Page
![Bug Detail Page](docs/screenshots/bug-detail.png)

### AI Investigation Section
![AI Investigation Section](docs/screenshots/ai-investigation.png)

### Developer Assigned Bugs
![Developer Assigned Bugs](docs/screenshots/developer-assigned.png)

### Analytics Dashboard
![Analytics Dashboard](docs/screenshots/analytics.png)

## 18. Known Limitations

- **NVIDIA Multimodal Image Safety Screening:** During live verification against `https://integrate.api.nvidia.com/v1`, text-only inference with `nvidia/nemotron-3.5-super-vl-120b-a12b` consistently succeeded, while requests containing `image_url` data URIs returned an upstream NVIDIA `503 content safety screening is temporarily unavailable` error. BugTrack AI handles this transparently by falling back to text-only analysis, recording `includedScreenshots: 0`, and displaying an explicit warning banner on the saved analysis rather than claiming screenshots were analyzed.
- **Ephemeral Local Disk Storage on Cloud Hosts:** Local screenshot storage (`server/uploads`) is suitable for local development and persistent-disk deployments. For ephemeral cloud containers, attach a persistent disk or swap `server/src/utils/storage.js` to S3/R2 object storage.
- **Non-Streaming AI Output:** AI analysis uses non-streaming structured JSON completion to enforce full Zod schema validation before saving to MongoDB.

## 19. Security Considerations

- Passwords hashed with `bcryptjs` (cost factor 10) and excluded from query projections by default (`select: false`).
- Backend RBAC middleware and project membership checks enforced on all protected routes, including bug reads, AI analysis triggers, and screenshot downloads.
- Strict enum validation on query parameters (`status`, `severity`, `priority`, `role`, `approvalStatus`) to prevent NoSQL operator injection.
- Magic-byte file signature validation (`PNG`, `JPG`, `WEBP`) and 5MB file size limit on uploads.
- Helmet CSP, CORS restrictions, authentication & AI endpoint rate limiters, and sanitized error responses preventing secret or stack trace exposure.
- Global `.env` excluded via `.gitignore`; zero backend secrets bundled into `client/dist`.

## 20. AI Development Experience

This project was developed with AI-assisted engineering (Antigravity) for scaffolding, refactoring, debugging, and test authoring, combined with independent code review, security hardening, and live verification against MongoDB Atlas and NVIDIA NIM.

### Code0 Usage

Pending actual Code0 activities and verification.

After real Code0 tasks are completed, document 3–5 specific activities below. For each activity, include:

1. Problem being addressed
2. Task given to Code0
3. How Code0 assisted
4. What was independently inspected
5. Tests or verification performed
6. Final outcome
