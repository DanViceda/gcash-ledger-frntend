# System architecture

## Deployment and trust boundaries

```mermaid
flowchart TB
  subgraph Client[Administrator device / browser]
    UI[React SPA<br/>React Router + Axios]
  end
  subgraph Hosting
    CDN[Vercel static hosting]
    API[Render Node.js service<br/>Express 5]
  end
  subgraph Data
    PG[(Supabase PostgreSQL)]
  end
  UI -->|HTML, JS, CSS| CDN
  UI -->|relative API paths + cookies + CSRF header| CDN
  CDN -->|vercel.json external rewrites| API
  API -->|pg Pool / TLS / parameterized SQL| PG
```

## Request lifecycle

1. Vite builds React source into static assets; Vercel serves the frontend.
2. React Router renders the requested page; protected pages wait for session check.
3. Axios requests same-origin API paths with credentials; mutating calls attach the CSRF header.
4. Vercel rewrites API prefixes (`auth`, `customers`, `balances`, `transactions`, `reports`) to the Render origin without changing browser-visible path.
5. Express applies security, JSON/cookie parsing, CORS and CSRF; protected routers validate the JWT/session against the admin row.
6. Route handlers validate, execute SQL, and invoke a `pg` transaction where financial integrity requires it.
7. PostgreSQL constraints and row locks protect the persisted ledger; JSON result returns through Render and Vercel.

## Module map

```mermaid
flowchart LR
  Auth[Authentication] --> Admin[(admins)]
  Customers[Customer module] --> Customer[(customers)]
  Tx[Transaction module] --> Transactions[(transactions)]
  Bal[Balance module / ledger] --> Opening[(opening_balances)]
  Bal --> Funding[(balance_fundings)]
  Bal --> Transfers[(balance_transfers)]
  Bal --> Recon[(balance_reconciliations)]
  Bal --> Lock[(balance_ledger_lock)]
  Tx --> Bal
  Reports[Reports] --> Transactions
  Reports --> Bal
  Auth --> Attempts[(login_attempts)]
  Tx --> Idem[(idempotency_records)]
  Bal --> Idem
```

## Local versus production routing

- Local frontend: Vite dev server uses proxy routes for API prefixes, default target `http://localhost:8081` (can be overridden by `VITE_API_TARGET`). Backend starts from `backend/` and requires configured database/JWT environment.
- Production: Vercel serves frontend and rewrites API prefixes to the Render backend. Render needs its own environment configuration, exact frontend origin in `CORS_ORIGINS`, production DB SSL, and any required verified CA file. Supabase remains database host.

## Operational limitations

The backend `/health` endpoint is liveness only; it does not perform a DB query on each call. Backend startup runs `SELECT 1`. Free-tier Render services may sleep while idle, delaying the next request. The browser may show application/API errors if the backend is sleeping, down, or misconfigured.
