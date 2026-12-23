# RentOps Frontend — Rental Property Operations Web Application

[![React](https://img.shields.io/badge/React-19.3-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-6.0-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-8.3-646CFF?logo=vite&logoColor=white)](https://vite.dev/)
[![Vitest](https://img.shields.io/badge/Vitest-5.0-6E9F18?logo=vitest&logoColor=white)](https://vitest.dev/)

Responsive Single-Page Application (SPA) for **RentOps** — an operational management platform for boarding houses, rental rooms, serviced apartments, and mini-apartments in Vietnam.

- **Staging Web App:** `https://rentops.cloud`
- **Backend API:** `https://api.rentops.cloud`
- **Backend Repository:** `quan_ly_van_hanh_bat_dong_san_backend`

---

## Table of Contents

- [Overview](#overview)
- [Key Capabilities](#key-capabilities)
- [Tech Stack](#tech-stack)
- [Repository Structure](#repository-structure)
- [Prerequisites](#prerequisites)
- [Quick Start](#quick-start)
- [Configuration & Local Proxy](#configuration--local-proxy)
- [Available Scripts](#available-scripts)
- [Testing & Code Quality](#testing--code-quality)
- [CI/CD & Cloud Deployment](#cicd--cloud-deployment)
- [Documentation Index](#documentation-index)
- [Team](#team)

---

## Overview

The RentOps web interface provides dedicated, role-aware workflows for **Admin**, **Host**, and **Customer** users across desktop and mobile browsers (responsive down to `360px` viewport width).

- **Admin Workspace:** Manage `Host` accounts, approval/lock states, and system-level configuration.
- **Host Workspace:** Operate properties visually via floor plans, manage tenants/contracts/assets, record batch meter readings, issue invoices with VietQR, reconcile payment receipts, track the Cash Ledger, and view real-time KPIs & reports.
- **Customer Portal:** Inspect current room & lease details, monitor provisional monthly utility charges, view invoices with scannable **VietQR** codes, copy transfer references, and upload payment proof images.

---

## Key Capabilities

- **Responsive Design (`≥ 360px`):** Adaptive sidebar/drawer navigation and stacked card layouts for mobile browsers.
- **Role-Based Route Guards & Session Refresh:** Automatic cookie-based session hydration, silent token refresh, and role-scoped menus.
- **Precision Numeric Handling:** Uses `lossless-json` to preserve exact monetary values and large numeric IDs from the Java backend.
- **Resilient Edge-Case UX:** Standardized loading skeletons, empty states, form validation, network/timeout error banners, and optimistic concurrency conflict prompts.
- **Comprehensive Test Pyramid:** Unit/component tests (`Vitest` + React Testing Library) paired with automated Chromium browser E2E scripts (`Puppeteer`).

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **UI Library** | React 19.3, TypeScript 6.0 |
| **Build Tool & Dev Server** | Vite 8.3 (`@vitejs/plugin-react`) |
| **JSON Precision** | `lossless-json` |
| **Linting & Type Checking** | ESLint 10 (`typescript-eslint`, `eslint-plugin-react-hooks`), `tsc -b` |
| **Unit & Component Testing** | Vitest 5.0, `@testing-library/react`, `@testing-library/user-event`, `jsdom`, `@vitest/coverage-v8` |
| **Browser E2E Testing** | `puppeteer-core` |
| **CI/CD & Hosting** | Jenkins, Gitleaks, SonarQube, Trivy, AWS Amplify, AWS WAF, Amazon Route 53 |

---

## Repository Structure

```text
quan_ly_van_hanh_bat_dong_san_frontend/
├── public/                 # Static public assets
├── src/
│   ├── components/         # Reusable UI components, modals, layout shells
│   ├── hooks/              # Custom React hooks (auth, filters, data fetching)
│   ├── pages/              # Route-level pages grouped by role and module
│   ├── services/           # Typed REST API clients communicating with backend
│   ├── types/              # Shared TypeScript interfaces and DTOs
│   └── utils/              # Formatters (VND currency, dates), validators
├── tests/
│   └── browser/            # Automated Puppeteer E2E test suites & runners
├── docs/                   # Frontend module specs and verification checklists
├── eslint.config.js        # Flat ESLint configuration
├── vite.config.ts          # Vite build config and local /api, /oauth2 proxy
├── vitest.config.ts        # Vitest and coverage configuration
└── Jenkinsfile             # 7-stage DevSecOps CI/CD pipeline
```

---

## Prerequisites

- **Node.js 20 LTS+** and **npm 10+**
- **RentOps Backend** running locally on `http://localhost:8080` (or a reachable staging API URL)

---

## Quick Start

### 1. Install dependencies

```bash
npm ci
```

### 2. Start the development server

```bash
npm run dev
```

Vite starts the dev server (default `http://localhost:5173`) and automatically proxies `/api` and `/oauth2` requests to `http://localhost:8080`.

### 3. Build for production

```bash
npm run build
npm run preview
```

---

## Configuration & Local Proxy

| Variable | Required | Default | Description |
| :--- | :---: | :--- | :--- |
| `VITE_API_URL` | No | `/api/v1` | Base URL for backend REST API calls. Leave unset in local dev to use the built-in Vite proxy; set to `https://api.rentops.cloud/api/v1` in production builds. |

In local development, [`vite.config.ts`](vite.config.ts) proxies:
- `/api` → `http://localhost:8080`
- `/oauth2` → `http://localhost:8080`

This keeps cookies same-origin during development and avoids CORS friction.

---

## Available Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start Vite development server with HMR |
| `npm run build` | Run TypeScript project build (`tsc -b`) and Vite production bundle |
| `npm run preview` | Preview the built `dist/` bundle locally |
| `npm run lint` | Run ESLint across the entire repository |
| `npm test` | Run all Vitest unit and component tests once |
| `npm run test:watch` | Run Vitest in interactive watch mode |
| `npm run test:coverage` | Run Vitest and generate V8 code coverage report (`coverage/`) |
| `npm run test:e2e:core` | Run core Puppeteer browser E2E test group |
| `npm run test:e2e:all` | Run all Puppeteer browser E2E suites |

---

## Testing & Code Quality

Run the full local verification suite before opening a Pull Request:

```bash
npm run lint
npx tsc -b
npm test
```

Quality gates enforced in CI:
- **Lint & Type Check:** `0` ESLint errors, `0` TypeScript compilation errors.
- **Static Analysis (SonarQube):** `0` Blocker/High issues, Maintainability Rating **A**, Coverage **77.6%**, Duplication **2.1%**.
- **Secret Scanning (Gitleaks):** `0` exposed secrets.
- **Dependency Scan (Trivy FS):** Scans `package-lock.json` for vulnerable dependencies.

---

## CI/CD & Cloud Deployment

Every merge to `main` triggers the **Jenkins DevSecOps pipeline** (`Jenkinsfile`):

1. **Gitleaks** secret scan
2. **`npm ci` + `npm run lint` + `npm test` + `npm run build`**
3. **SonarQube** static analysis & coverage upload
4. **Trivy FS** dependency vulnerability scan
5. **AWS Amplify** automated hosting deployment behind **AWS WAF** and **Amazon Route 53** (`https://rentops.cloud`).

---

## Documentation Index

Detailed feature documentation and verification records live in [`docs/`](docs/):

### Authentication, Session & Accounts
- [Session refresh & token lifecycle](docs/session-refresh.md)
- [UC04 – User profile management](docs/uc04-profile.md)
- [UC05 – Change password](docs/uc05-change-password.md)
- [UC06 – Password recovery flow](docs/uc06-password-recovery.md)
- [UC07 – Admin Host account management](docs/uc07-host-accounts.md)
- [UC08 – Frontend implementation notes](docs/UC08-frontend.md)

### Assets, Services & Customers
- [Service catalog UI](docs/service-catalog.md)
- [UC17 – Asset catalog UI](docs/UC17.md) ([Verification](docs/UC17-verification.md))
- [UC18 – Asset placement & room transfer UI](docs/UC18.md) ([Verification](docs/UC18-verification.md))
- [UC22 – Customer lookup & stay history UI](docs/UC22.md)

### Meter Readings, Provisional Charges & Room Services
- [UC36 – Room service configuration UI](docs/UC36.md)
- [UC37 – Periodic meter readings UI](docs/UC37.md) ([Verification](docs/UC37-verification.md))
- [UC39 – Provisional charges UI](docs/UC39.md)
- [UC40 – Usage & fee adjustments UI](docs/UC40.md)

---

## Team

Developed as part of the Specialized Project (*Tiểu luận chuyên ngành — Công nghệ Thông tin*), **Ho Chi Minh City University of Technology and Education (HCMUTE)**, Semester I, 2026–2027.

- **Lê Quang Hưng** (`23110110`) — Frontend, Backend, SRS/SDD
- **Nguyễn Thái Bảo** (`23110078`) — Frontend, Backend, DevSecOps CI/CD & AWS Infrastructure
- **Advisor:** TS. Mai Anh Thơ
