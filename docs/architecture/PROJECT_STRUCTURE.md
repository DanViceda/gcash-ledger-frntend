# Project structure and file inventory

Inventory reflects the current source tree, excluding dependency/build/cache directories (`node_modules`, `dist`, `.idea`). Environment values are deliberately not reproduced. “Active” means referenced by current entry points/imports or runtime scripts; “uncertain” means not established by static inspection.

```text
gcash-ledger/
├── .gitignore
├── backend/
│   ├── .env.example
│   ├── API.md
│   ├── README.md
│   ├── package.json
│   ├── package-lock.json
│   ├── migrations/
│   │   ├── 001_initial_schema.sql
│   │   └── 002_balance_fundings.sql
│   ├── src/
│   │   ├── app.js
│   │   ├── server.js
│   │   ├── config/{env.js,production.js}
│   │   ├── database/pool.js
│   │   ├── middleware/{auth.js,csrf.js,errors.js}
│   │   ├── modules/
│   │   │   ├── auth/{password.js,router.js}
│   │   │   ├── balances/{ledger.js,router.js}
│   │   │   ├── customers/router.js
│   │   │   ├── reports/router.js
│   │   │   └── transactions/router.js
│   │   ├── scripts/reset-admin-password.js
│   │   └── utils/{http.js,idempotency.js,money.js,phone.js}
│   └── tests/{domain.test.js,password.test.js,production-config.test.js}
├── frontend/
│   ├── .env.example
│   ├── README.md
│   ├── eslint.config.js
│   ├── index.html
│   ├── package.json
│   ├── package-lock.json
│   ├── vercel.json
│   ├── vite.config.js
│   ├── public/{favicon.svg,icons.svg}
│   ├── src/
│   │   ├── App.jsx, App.css, main.jsx
│   │   ├── assets/{hero.png,react.svg,vite.svg}
│   │   ├── components/
│   │   │   ├── ProtectedRoute.jsx
│   │   │   ├── customers/CustomerDetails.jsx
│   │   │   ├── transactions/{TransactionDetails.jsx,TransactionTable.jsx}
│   │   │   └── ui/{BalanceFields,Detail,EmptyState,MetricCard,Modal,PageHeading,Pagination,Skeleton}.jsx
│   │   ├── context/{AuthContext.jsx,ToastContext.jsx}
│   │   ├── layouts/AppLayout.jsx
│   │   ├── pages/{Balances,Customers,Dashboard,Login,Reports,Settings,TransactionForm,Transactions}.jsx
│   │   ├── services/{api.js,api.test.js}
│   │   ├── styles/global.css
│   │   └── utils/{customerPhone.js,format.js}
│   └── tests/{customerPhone.test.js,money.test.js}
└── docs/architecture/ (this handover set)
```

## Backend files

| Path | Responsibility / dependencies | Status |
|---|---|---|
| `backend/src/server.js` | Startup: DB `SELECT 1`, optional admin bootstrap, listen and graceful shutdown; uses app, pool, auth router. | Active entry |
| `backend/src/app.js` | Express middleware, CORS, health route, CSRF, route registration, error/not-found handling. | Active |
| `backend/src/config/env.js` | Validates process environment with Zod; derives decoded JWT key and runtime config. | Active; do not publish values |
| `backend/src/config/production.js` | Enforces production HTTPS origins, secure cookies, and DB SSL. | Active |
| `backend/src/database/pool.js` | `pg.Pool`, optional configured CA file with verification, transaction helper. | Active |
| `backend/src/middleware/{auth,csrf,errors}.js` | JWT/session validation, double-submit CSRF, async/error serialization. | Active |
| `backend/src/modules/*/router.js` | Route handlers and SQL/business operations for auth, balances, customers, reports, transactions. | Active |
| `backend/src/modules/balances/ledger.js` | Fee-mode balance deltas, funding, lock acquisition, expected balances, nonnegative checks. | Active |
| `backend/src/modules/auth/password.js` | Password-change validation and bcrypt update inside caller transaction. | Active |
| `backend/src/utils/{money,phone,http,idempotency}.js` | Exact centavo parsing/formatting, phone normalization, paging/IDs/date parsing, deduplication. | Active |
| `backend/src/scripts/reset-admin-password.js` | Local/admin password reset utility. | Active utility; destructive credential effect, inspect README before use |
| `backend/migrations/*.sql` | Supabase PostgreSQL schema and additive balance objects. | Active schema history; not auto-run by server |
| `backend/tests/*.test.js` | Node test-runner domain, password and production config tests. | Active test suite |
| `backend/API.md`, `backend/README.md` | API and setup guidance. | Active docs; may not cover every runtime nuance |
| `backend/.env.example` | Variable-name/template guide. | Active template; never substitute for production secrets |

## Frontend files

| Path | Responsibility / dependencies | Status |
|---|---|---|
| `frontend/src/main.jsx` | React DOM entry, global stylesheet, dark-theme initialization. | Active; locally modified at inspection |
| `frontend/src/App.jsx` | BrowserRouter routes and provider composition. | Active |
| `frontend/src/context/AuthContext.jsx` | Session restoration and sign-in/out state. | Active |
| `frontend/src/context/ToastContext.jsx` | Toast notifications and dismissal timers. | Active |
| `frontend/src/components/ProtectedRoute.jsx` | Waits for session restore and redirects anonymous users. | Active |
| `frontend/src/layouts/AppLayout.jsx` | Sidebar/mobile navigation, top bar, user identity, sign-out. | Active |
| `frontend/src/pages/*.jsx` | Dashboard, transaction form/list, customers, balances, reports, login, settings. | Active; Login.jsx locally modified |
| `frontend/src/components/**` | Customer/transaction details and reusable UI primitives. | Active |
| `frontend/src/services/api.js` | Axios client, CSRF, auth calls, idempotency keys and user-safe error messages. | Active |
| `frontend/src/utils/*.js` | Phone and display/money formatting helpers. | Active |
| `frontend/src/styles/global.css`, `frontend/src/App.css` | Global and app visual styling. | Active; global.css untracked and index.css deleted in working tree at inspection |
| `frontend/vercel.json` | Production API rewrites from Vercel to Render. | Active deployment config |
| `frontend/vite.config.js` | React/Tailwind Vite plugins and local API proxy. | Active dev/build config |
| `frontend/package.json` | Frontend scripts and dependencies. | Active |
| `frontend/src/assets/{hero.png,react.svg,vite.svg}` | Static assets. | Present; usage was not established for every asset; starter SVGs may be unused |
| `frontend/src/pages/Login.css` | Login-specific stylesheet. | Untracked local file; whether imported/needed is uncertain |
| `frontend/src/services/api.test.js`, `frontend/tests/*.test.js` | API, phone and money tests. | Active test files |

## Working-tree changes at inspection

Uncommitted changes existed in `frontend/src/index.css` (deleted), `frontend/src/main.jsx`, and `frontend/src/pages/Login.jsx`; untracked files were `frontend/src/pages/Login.css` and `frontend/src/styles/global.css`. They were preserved and not edited by this documentation task. Treat this tree description as a snapshot, not a statement that those changes are committed or deployed.

## Legacy and local-only items

No Spring Java sources, Maven wrapper/POM, or Flyway migration directory appeared in the current source inventory or tracked-file query at inspection. The current SQL migrations are `backend/migrations/001_initial_schema.sql` and `002_balance_fundings.sql`; they are not legacy Flyway files. A root `.idea/` folder exists locally but is IDE state, not app runtime. See `LEGACY_AND_CLEANUP.md` for caveats.
