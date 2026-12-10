# Backend architecture

## Runtime layout and request path

There are route modules with inline asynchronous handlers rather than separate controller/service layers. Financial logic is factored into `modules/balances/ledger.js` and shared utilities.

```mermaid
sequenceDiagram
  participant Browser
  participant Vercel
  participant Express
  participant Middleware as CSRF/Auth/route handler
  participant PG as pg Pool
  participant DB as Supabase PostgreSQL
  Browser->>Vercel: same-origin API request
  Vercel->>Express: rewrite API route
  Express->>Middleware: security, JSON, cookies, CORS
  Middleware->>PG: parameterized query / transaction
  PG->>DB: PostgreSQL over TLS
  DB-->>Browser: JSON response via Express/Vercel
```

`src/server.js` loads validated config via imports, checks DB connectivity, optionally bootstraps an admin only if both bootstrap variables are provided and the admin table is empty, then listens on configured `PORT`. `src/app.js` sets Helmet, credentialed CORS, JSON body parsing and cookies; serves `/health`; applies CSRF; registers `/auth`, `/customers`, `/transactions`, `/balances`, `/reports`; then not-found and error handlers.

Route handlers query `pg` directly. `asyncRoute` forwards rejected promises. SQL values use placeholders; dynamic report grouping interpolates only a validated allowlist. Database errors are mapped to generic client messages for 500 responses; structured server logs contain error code and path, not credentials.

## Endpoint inventory

Unless noted, application endpoints require the `auth_token` cookie. Mutating methods also require matching `XSRF-TOKEN` cookie and `X-XSRF-TOKEN` header. JSON bodies are used. Exact response shapes are defined by handlers and `backend/API.md`; summaries below avoid implying undocumented fields.

| Method / path | Auth | Purpose / behavior |
|---|---:|---|
| `GET /health` | No | Liveness response `{status:"ok"}`; does not query DB per request. Startup separately checks DB. |
| `GET /auth/csrf` | No | Issues CSRF cookie and returns token/header name; no-store. |
| `POST /auth/login` | No | Username/password login; IP rate limit and persistent failed username threshold; returns username/session expiry and sets auth cookie. |
| `GET /auth/me` | Yes | Returns authenticated admin username. |
| `POST /auth/logout` | Yes + CSRF | Increments `auth_version`, clears cookie; invalidates prior JWTs. |
| `POST /auth/change-password` | Yes + CSRF | Validates current/new/confirmation, hashes new password, increments auth version, clears cookie. |
| `GET /customers` | Yes | Paginated customer list/search; supports search, phoneNumber/name filters. |
| `POST /customers` | Yes + CSRF | Creates customer after phone/name validation; duplicate normalized phone is 409. |
| `GET /customers/:id` | Yes | Customer details. |
| `PUT /customers/:id` | Yes + CSRF | Edits name/phone; duplicate phone is 409. |
| `GET /customers/:id/transactions` | Yes | Paginated transaction history with optional date/type/status filters. |
| `GET /transactions/fee-preview` | Yes | Fee preview from integer centavo query input. |
| `POST /transactions` | Yes + CSRF | Creates transaction; requires `Idempotency-Key`; validates customer, ref, type, fee mode and balance. |
| `GET /transactions` | Yes | Paginated/filterable/searchable history. |
| `GET /transactions/:id` | Yes | One transaction detail. |
| `POST /transactions/:id/void` | Yes + CSRF | Voids a completed transaction with reason, under ledger lock; refuses negative resulting balances. |
| `GET /balances/opening` | Yes | Opening balance record; 404 if absent. |
| `GET /balances` | Yes | Expected cash, GCash, and combined balances. |
| `POST /balances/fundings` | Yes + CSRF | Adds a cash or GCash funding event; idempotency key required. |
| `GET /balances/fundings` | Yes | Paginated funding history. |
| `POST /balances/transfers` | Yes + CSRF | Cash↔GCash transfer; idempotency key required and source cannot go negative. |
| `GET /balances/transfers` | Yes | Paginated transfer history. |
| `GET /balances/transfers/:id` | Yes | Transfer detail. |
| `POST /balances/transfers/:id/reverse` | Yes + CSRF | Records a reverse transfer with reason; cannot reverse reversal/already reversed or create negative balance; idempotency key required. |
| `POST /balances/reconciliations` | Yes + CSRF | Stores expected vs actual balances and variance; idempotency key required. |
| `GET /balances/reconciliations` | Yes | Paginated reconciliation history. |
| `GET /reports/today` | Yes | Manila business date, daily earnings/count/volume, expected balances, latest reconciliation, recent transfers. |
| `GET /reports/earnings` | Yes | Date range and `groupBy=day|month|year`; earnings and counts by type. |

## Financial consistency

Money enters the API as integer centavos and is parsed to `BigInt` where exact arithmetic matters. Fee is computed from configured step/rate. `ledger.delta()` computes cash and GCash changes for each type and fee mode. `expectedBalances()` recomputes the ledger from opening balances, fundings, completed transactions, and transfers; voided transactions are omitted.

Mutations that affect balances use a PostgreSQL transaction helper (`BEGIN`, callback, `COMMIT`, rollback on failure) and `lockOpening()` obtains `FOR UPDATE` on the singleton `balance_ledger_lock` row. This serializes ledger-affecting writes even if there is no opening-balance row. Transactions, fundings, transfers, reversals, and reconciliations use request idempotency where implemented. Voiding is atomic and locks the affected transaction row as well as the ledger lock.

## Error and validation behavior

Input checks are implemented in route handlers and parsing utilities. `http.js` constrains paging/IDs/date instants; `money.js` requires exact integer centavos and bounds to PostgreSQL bigint; `phone.js` normalizes/validates phone input. Parameterized query values guard user input; error middleware maps common constraint conflicts and avoids sending internal error text on 500s. Do not assume every field is validated by a schema library; inspection shows inline validation.

## API documentation

`backend/API.md` is the companion human reference. The running server does not automatically apply SQL migrations; migration state must be managed deliberately outside startup. See `DATABASE_ARCHITECTURE.md`.
