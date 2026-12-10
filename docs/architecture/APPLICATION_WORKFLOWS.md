# Application workflows

This document follows current frontend routes and Express handlers. The browser provides input, preview, and confirmation; the backend validates and owns persisted financial outcomes.

## Login and session restoration

1. `AuthProvider` requests `GET /auth/csrf`, then `GET /auth/me`.
2. On login, the API client refreshes CSRF, posts username/password to `/auth/login`, then refreshes CSRF again.
3. Express checks username limits and password byte limit, checks persistent recent failures, bcrypt-compares the stored hash, records the attempt, and issues a signed HS256 JWT in an HttpOnly, Secure-in-production, SameSite Strict cookie.
4. `requireAuth` verifies algorithm, issuer, token expiry, and current admin row/auth version on authenticated calls.
5. Logout increments `auth_version` and clears the cookie. Password change validates current/new/confirmation, updates bcrypt hash and auth version in a DB transaction, then clears cookie.

## Dashboard and navigation

Protected route waits while `/auth/me` is checked. Dashboard requests `/reports/today` and recent `/transactions`; the shared shell presents navigation and admin identity. API failure appears as page feedback; failed authentication dispatches an event that clears frontend user state.

## Customer workflow

1. Customers page requests paginated `/customers` with search filters.
2. Create submits name and phone; backend normalizes phone and enforces duplicate normalized phone uniqueness.
3. Detail allows updating customer name/phone and retrieves `/customers/:id/transactions` history.
4. Transaction form can search customers by name/phone and associate a selected result. Leaving customer blank creates a walk-in transaction with nullable `customer_id`.

## Transaction creation

1. Operator selects Cash In, Cash Out, or Load; optionally selects an existing customer.
2. Amount in pesos is converted to integer centavos; frontend requests `/transactions/fee-preview` from backend.
3. Operator chooses `ON_TOP` or `DEDUCTED`, enters actual reference and optional notes, reviews calculated amount/fee/payment or receive total, then confirms.
4. Frontend sends `POST /transactions` plus an idempotency key. Backend validates types, fee mode, reference, customer binding, note length and exact centavos; computes the fee again; serializes with ledger lock; checks duplicate reference and nonnegative resulting balances; stores event and idempotent response atomically.
5. A timeout can have an uncertain result; UI warns to inspect history before retrying. Same-key retry is designed to avoid duplicate creation.

## Voiding

Operator opens transaction details, provides a reason, and posts `/transactions/:id/void`. Backend locks ledger and transaction rows, permits only completed transactions, computes balance effect if removed, and refuses a void that would make a balance negative. It updates status, void timestamp and reason; the transaction remains auditable and excluded from expected balance/earnings calculations.

## Balance workflows

- **Opening balance:** `GET /balances/opening` reports the singleton opening row or 404 until initialized. The inspected route inventory has no endpoint for creating/editing the opening row; setup is not documented as an in-app action in these handlers.
- **Funding:** post account, amount, notes and idempotency key to `/balances/fundings`; backend validates and records event under ledger lock.
- **Transfer:** choose direction and amount; backend locks ledger, computes expected balance, ensures source sufficiency, inserts transfer with before/after snapshots. Reverse action requires reason and records a compensating transfer; it refuses repeat/reversal reversal or negative destination effect.
- **Reconciliation:** submit actual cash and GCash amounts; backend calculates expected balances and differences under lock and stores an audit record. It records comparison rather than modifying ledger totals.

## History and reports

Transaction/customer/funding/transfer/reconciliation screens retrieve paginated history. `/reports/today` derives business date using `Asia/Manila`, aggregates completed transaction fees/count/volume for that local day, calculates balances, includes latest reconciliation and recent transfers. `/reports/earnings` accepts inclusive date strings and `groupBy=day|month|year`, uses Manila date grouping and returns zero-filled periods in the requested range.

## Cross-cutting

All non-safe HTTP requests other than login require CSRF cookie/header equality. Protected endpoints use admin auth. Database constraints, parameterized SQL, transaction boundaries and row locks—not frontend calculations—are final authority for financial state.
