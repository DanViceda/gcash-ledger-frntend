# Application overview

## Purpose

GCash Ledger is a private, administrator-only ledger for a small store that records Cash In, Cash Out, and Load transactions, customer information, cash and GCash balances, and earnings/reconciliation reports. Customers have no login or direct access. It records ledger activity; it does not execute GCash transfers.

## Current stack

- Frontend: React 19, Vite 8, JavaScript/ES modules, Tailwind CSS 4, React Router 7, Axios, Lucide React, Recharts.
- Backend: Node.js (package engine `>=20`), Express 5, ES modules, `pg`, PostgreSQL.
- Database: Supabase-hosted PostgreSQL, defined by checked-in SQL migrations.
- Hosting observed in project configuration/history: Vercel frontend, Render API, Supabase database. `frontend/vercel.json` proxies API paths to the Render origin.
- Authentication: bcrypt, signed JWT in an HttpOnly cookie, CSRF token cookie/header, and login throttling.

## Architecture

```mermaid
flowchart LR
  U[Administrator browser] --> V[Vercel: React static app]
  V -->|/auth /customers /transactions /balances /reports| R[Render: Express API]
  R -->|TLS via pg Pool| S[(Supabase PostgreSQL)]
```

The frontend's Axios client uses same-origin relative paths. In production the Vercel rewrite sends API paths to Render; locally, Vite's development proxy targets `http://localhost:8081` by default. Express owns validation, authentication, fee computation, balance calculations, and persistence. PostgreSQL is the durable source of truth.

## Major modules

- Authentication and session: `backend/src/modules/auth/`, `backend/src/middleware/auth.js`, `backend/src/middleware/csrf.js`; frontend `AuthContext` and `ProtectedRoute`.
- Customers: administrator-maintained records and transaction history.
- Transactions: three transaction types, fee modes, search/history, and voiding.
- Balances: opening balances, audited fundings, transfers/reversals, expected-balance calculation, reconciliation.
- Reports/dashboard: daily summary and date-range earnings grouped by day, month, or year using Asia/Manila business dates.
- UI state: shared shell, toast context, reusable form/table/modal components.

## Runtime entry points

- Backend starts through `backend/package.json` script `npm start` → `backend/src/server.js` → `backend/src/app.js`.
- Frontend starts locally with `npm run dev` from `frontend/`; Vite loads `frontend/src/main.jsx` → `App.jsx`.
- Production API routing is declared in `frontend/vercel.json`.

See the linked architecture documents in this directory for endpoint, schema, workflow, security, structure, and legacy detail. Documentation describes the inspected working tree on 2026-11-17; some frontend files have uncommitted local changes.
