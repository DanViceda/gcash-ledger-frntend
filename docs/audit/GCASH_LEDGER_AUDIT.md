# GCash Ledger technical assessment

**Decision on 7 December 2026: not ready for an unrestricted production rollout on the available evidence.** The code implements a useful single-ledger operator workflow. Keep the architecture. The release decision turns on auditability of corrections, consistent reads, reproducible deployment, and whether recovery and concurrency controls work against a real, isolated PostgreSQL instance.

## Scope and evidence

Reviewed the local working tree at HEAD `6090346`, including uncommitted work. Before audit documentation there were 53 short-status entries, including 38 untracked files. A clean checkout of HEAD is a different artifact. Scope includes both manifests and lockfiles, router mounts and SQL, all three migrations, current pages, shared controls, configuration, tests and existing architecture notes. Runtime evidence in this audit consists of two test suites, frontend lint and a temporary-directory build. The earlier chat also records fixture-based browser exercises and a prior seven-day reconciliation against authenticated records. Those results apply to their respective snapshots. No production inspection, database write, migration, deployment, secret inspection or source change was part of this audit.

## Business scope

An administrator records a customer's externally completed GCash service, captures its actual reference, accounts for the fee, and tracks two kinds of float: physical cash and GCash funds. Adjustments change float, transfers relocate it, reconciliation records discrepancies, and reports aggregate earnings. This is an operational register. No payment initiation, wallet-provider settlement feed, independent bank confirmation, customer login, branch isolation or accounting general ledger was found. Accuracy of the reference and counted cash depends on the operator. The single administrator permission level suits a trusted owner-operated counter; verify that assumption before onboarding additional staff.

## Reading guide

| Document | Decision it supports |
|---|---|
| [Architecture](#architecture-interface-and-operations) | Where a request goes, which parts own state, and how the system scales |
| [API inventory](#api-inventory) | Auth, inputs, outputs, callers and exceptions for each route |
| [Database](#database-and-integrity) | What the schema enforces and what the application must enforce |
| [Financial logic](#financial-correctness-and-reporting) | How to independently recompute balances, voids and report totals |
| [Security](#defensive-security-and-privacy-review) | Identity, authorization, dependencies, privacy and deployment evidence |
| [Findings](#prioritized-technical-findings) | Classified defects, risks and source locations |
| [Testing](#qa-evidence-and-proposed-test-matrix) | Executed checks and proposed release tests |
| [Roadmap](#prioritized-improvement-roadmap) | Implementation order, effort and release acceptance criteria |

## Capabilities and module assessment

Paths below are relative to frontend/src unless prefixed otherwise. API and table details are expanded in the inventories.

| Module and source | Workflow, interfaces and data | Strength | Gap or next action |
|---|---|---|---|
| Login, context/AuthContext.jsx, components/ProtectedRoute.jsx | Anonymous visitor signs in, restores session via /auth/me, authenticated user reaches protected routes. admins, login_attempts | Server rechecks identity on requests | Distinguish unconfirmed logout from successful revocation |
| layouts/AppLayout.jsx | Navigation, profile, sign-out, live Manila clock; auth context, router | Consistent shell across pages | Check mobile navigation and focus after route changes in CI |
| pages/Dashboard.jsx, DashboardCharts.jsx | /reports/today, /reports/earnings, paged /transactions; balances, fees, type counts, quick entry and history | Whole-day counts are independent of seven-row preview | Latest report and ledger records can come from different instants |
| pages/Transactions.jsx, components/transactions | Filter and page transactions, see details, void completed entry with reason | Explicit filters and server enforcement | Superseded list requests and missing void actor |
| pages/TransactionForm.jsx | Optional customer search, server fee preview, review and keyed creation | Operator confirms real reference, duplicate submit guard | Exactness at large numeric limits; verify lost response/retry |
| pages/Customers.jsx, components/customers | Create, edit, search and inspect customer history; customers, transactions, admins | Unique phones and cancellable directory search | Editing a customer changes the joined identity on historic views; clarify business need for historical snapshots |
| pages/Balances.jsx | Expected balances, adjustments, legacy funding history, transfer/reversal and reconciliation | Explicit preview, partial-response handling and before/after evidence | Notes shared across independent forms; reversal display depends on loaded page |
| pages/Reports.jsx, components/reports | Today, date-filtered chart, last seven days, paged details and print previews | Checked daily print preparation and privacy-conscious print columns | No immutable reporting cutoff; reproduce cross-request changes in tests |
| pages/Settings.jsx | Signed-in account, password change, sign-out via /auth | Current-password verification and session-version change | Password text describes one session although version change affects all sessions |
| Administrator lifecycle | Auth router bootstrap and backend/src/scripts/reset-admin-password.js | Controlled first account and local recovery | No user management screen or role assignment API; decide if genuinely needed |

## Quality scorecard

Scores are engineering judgments on the inspected evidence. A 5 indicates functional implementation with material verification or maintenance gaps. A 7 indicates strong design with bounded gaps.

| Category | Score | Basis |
|---|---:|---|
| Architecture | 7 | Simple browser/API/database boundaries; cross-module replay concentrates write cost |
| Frontend code | 6 | Cancellable requests in several flows, uneven stale-result handling and dense page components |
| Backend code | 6 | Shared money, lock, idempotency and auth primitives; long route bodies mix SQL, policy and mapping |
| Database design | 7 | Strong FK, uniqueness and adjustment-delta protections; void attribution and some direct-write invariants incomplete |
| Financial accuracy | 6 | Exact server arithmetic and well-defined fee rules; snapshot, boundary and DB integration evidence incomplete |
| Security | 6 | Backend enforcement and account revocation; full-power admin model and missing production-control evidence |
| Performance | Insufficient evidence | Build size measured; no representative database timings, execution plans, throughput or mobile profile |
| Reliability | 5 | Atomic financial writes and helpful network warnings; no restore drill or concurrent database test in scope |
| UI/UX | 7 | Consistent blue financial workspace, real balances and explicit confirmations; form-state leakage |
| Accessibility | 6 | Native drawer and button patterns in several flows, inconsistent modal focus handling; no assistive technology audit |
| Testing | 4 | 24 passing tests; high-impact persistence and browser protocols lack checked-in regression coverage |
| Documentation | 6 | Useful run and architecture notes; migration count, endpoints and release procedures need updating |
| Maintainability | 5 | Small module count, but duplicated projections, layered CSS overrides and long route statements |
| Scalability | Insufficient evidence | Linear replay and serialized writers are evident; capacity thresholds are unknown |
| Deployment readiness | 4 | Build works locally; release artifact, schema level, route rewrites, restore and isolation need verification |

## Final recommendation

Preserve server-calculated fees, centavo representations, keyed writes, the two-account invariant, unique references, read-only reconciliation and Manila-based reporting. Prioritize traceable voids, stable read snapshots, recoverable writes, and independently reproducible ledger tests over UI polish. The highest-value next sprint is a release candidate built from reviewed sources, a disposable PostgreSQL fixture, attribution for corrections and a recovery rehearsal. Defer new roles, exports and closing workflows until there is an identified operator need and an owner for the additional controls.

## Architecture, interface and operations

```mermaid
flowchart LR
  admin["Administrator"] --> browser["React SPA and BrowserRouter"]
  browser --> client["Axios with cookies and CSRF header"]
  client --> proxy["Vite development proxy or Vercel rewrites"]
  proxy --> api["Express middleware"]
  api --> auth["Session verification"]
  auth --> routes["Customers, transactions, balances, reports"]
  routes --> ledger["Financial rules and idempotency"]
  routes --> pool["pg pool"]
  ledger --> pool
  pool --> db[("PostgreSQL on Supabase")]
  browser --> print["Local browser print or PDF"]
```

### Repository map

```text
frontend/
  src/App.jsx, main.jsx       router and context providers
  src/context, layouts       auth, notifications, shell and clock
  src/pages                  route screens and scoped CSS
  src/components             shared UI, drawers, report preview and data checks
  src/services, utils        credentialed HTTP client, money, dates and phone rules
  src/styles, public         theme, shared controls, brand assets
  tests, src/services/*.test.js
  vite.config.js, vercel.json, package*.json
backend/
  src/server.js, app.js      startup, shutdown, middleware and route mounts
  src/config, database       Zod environment checks, TLS, pool and transaction boundary
  src/middleware, utils      auth, CSRF, errors, pagination, money and idempotency
  src/modules                auth, customers, transactions, balances, reports
  src/scripts                controlled administrator password reset
  migrations, tests          versioned SQL and Node tests
  README.md, API.md, package*.json
docs/architecture/           workflow, structure and historical implementation notes
docs/audit/                  this assessment
```

Frontend uses React, React Router, Axios, Lucide, Recharts, Vite, CSS and the Tailwind Vite plugin. Backend uses Express, Node ES modules, pg, bcrypt, JSON Web Tokens, Zod, Helmet, CORS and rate limiting. Separate npm lockfiles cover the two installation boundaries. No intermediate message broker or external GCash integration is evident. Express routers implement most controller, service and query responsibilities directly.

### Request lifecycle and runtime state

A protected screen waits for AuthContext restoration. The browser sends cookie credentials to a relative path, and Axios requests CSRF material for state changes. Express applies headers, permitted origins, bounded JSON parsing, cookies, CSRF and route authentication. Handlers validate input, use bound SQL values and return DTOs through shared money/paging helpers. Errors propagate through asyncRoute and the common error middleware. The client converts errors to action-specific messages; a 401 dispatches a session event. See frontend/src/services/api.js and backend/src/app.js.

PostgreSQL is authoritative. React local state holds filters, selected records and preview data; refs hold in-flight guards and idempotency keys. A refresh/unmount can lose an operation key. Context holds identity and toast state. Backend transaction callbacks retain one database client until commit or rollback. Safe retry semantics apply only to the same operation, normalized payload, administrator and key. Independent GETs do not form a snapshot.

### UI and accessibility

The shared shell, brand accent #1351AA, inline validation, tabular money, contained tables and status feedback are appropriate for repetitive counter work. Dashboard/Transactions/Customers support details without leaving the task. Balances displays financial actions and history in one workspace. Reports separates transaction volume from fees; Settings and Login retain their own layouts. New Transaction and Balances still depend on a custom Modal; compare it with the native dialog used by customer and transaction details. Check keyboard containment, trigger focus restoration, screen-reader announcements and zoom before declaring accessibility conformance. No measured contrast or assistive technology pass in this audit.

Shared CSS and page-level CSS both target inputs, table cells and modals. frontend/src/styles/shared/tables.css repeats table and pill rules, including !important money color; forms.css repeats input sizing and focus rules. Consolidate by control after capturing representative pages. Keep actual success/error meanings and avoid a global theme rewrite. Potential starter assets in frontend/src/assets should be checked against references and emitted build assets before removal. No confirmed memory leak; timers and AbortControllers have cleanup in multiple flows. Auth context memoization and bounded table pages help, but no profiling data justifies a rendering rewrite.

### Performance and failure domains

The single database and singleton ledger lock are deliberate consistency dependencies. Expected balance reads bring four event sets into Node; writes holding the lock perform similar work. Roughly 1k/10k/100k eligible transactions imply roughly 1k/10k/100k transaction rows visited per full replay plus other events. These are work estimates, not latency benchmarks. An index alone cannot remove a full-history dependency. Concurrent administrators queue behind the writer; a larger pool need not increase write throughput. Test conflicting and independent operations with 2, 5 and 10 workers, sampling lock wait, p95/p99, CPU, heap, query count and rollback rate. Introduce SQL aggregates or verified checkpoints only after matching replay on historical fixtures. Substring customer searches plus COUNT and OFFSET become costlier as directories grow. Benchmark deep pages and representative names before adding indexes.

Frontend build emitted one 801.49 kB JS asset (239.23 kB gzip). Chart and print screens are candidates for route-level lazy imports. Daily print intentionally gathers all pages and creates a complete DOM for local printing. Test long reports for memory and privacy. Balances refetches five resources when either history page changes; today reporting also includes recent transfers/reconciliation for consumers that may need only totals. Split fetch dependencies or offer a smaller projection after measuring.

### Delivery and developer experience

The backend README gives local setup, TLS verification, startup and recovery commands. The frontend README and Vite config establish the proxy. Environment categories include database URL, TLS/CA/pool limit, JWT signing material and issuer, cookie mode, CORS, trusted proxy hops, fee parameters, port, and optional first-admin bootstrap. Only the Vite proxy target is needed for frontend development. Runtime secret values were excluded.

Migrations are manually applied in order. Startup probes database connectivity and can bootstrap the first administrator; it does not attest schema version. /health responds from Express without querying PostgreSQL. Process error/shutdown handlers and structured errors exist; availability alerts, DB permission inventory, tested rollback, encrypted off-site backup and retention settings need operator evidence. Vercel rules forward API prefixes to a fixed host; unlike the Vite HTML-navigation bypass, the checked-in rules have no explicit SPA fallback or HTML/API distinction. Verify direct navigation, refresh and JSON fetches on the actual deployment. A staging/production separation guarantee cannot be derived from sample environment files. No repository CI definition was found in the inventory. Add a single starting README linking install, migration baseline through 003, test commands, deployment, common auth/connection failures, rollback and restore drill.

## API inventory

All paths are relative to the Express origin. Sources are backend/src/app.js:21 and backend/src/modules/{auth,customers,transactions,balances,reports}/router.js. Listed query/body fields are the accepted operational inputs. Empty means no payload. Outputs below are DTOs, never raw database connections or tokens in local storage.

**Shared contracts.** A = authenticated administrator, authorized across the single ledger. P = public. State-changing routes except login require the CSRF header/cookie pair. K = Idempotency-Key (8–128 supported ASCII characters), bound to admin, operation and request hash. Page accepts zero-based page and size 1–100, default 20, and returns content, page, size, totalElements, totalPages. Monetary values are integer centavos, JSON numbers inside the safe range and decimal strings beyond it. Row IDs may be strings. Time filters include from and exclude to. Report date filters include both calendar dates.

**Errors applicable to every row.** A routes can return 401, unsafe protected routes 403, and database/unexpected failures 500. Validation usually produces 400, absent/invalid resource IDs 404, duplicates/business conflicts 409. K reuse with altered payload returns 409. Standard errors include timestamp/status/message; some auth errors have only status/message. CORS rejection and malformed fields lack uniform mapping. Distinct cases are listed below.

| Method/path | Access | Inputs and rules | Success response and purpose | Consumers / specific failure |
|---|---|---|---|---|
| GET /health | P | None | 200 status ok (liveness) | Operations; other methods 405 |
| GET /auth/csrf | P | None | Token + headerName and CSRF cookie | API client, auth startup |
| POST /auth/login | P | username ≤50, nonempty password ≤72 UTF-8 bytes | username, expiresInSeconds, session cookie | Login; 401 invalid, 429 throttled |
| GET /auth/me | A | None | username | AuthContext session restore |
| POST /auth/logout | A | None | 204; increment version and clear cookie | Shell, Settings |
| POST /auth/change-password | A | currentPassword, newPassword, confirmPassword; current valid, different matching new password, ≥12 characters and ≤72 bytes | 204; new hash, clear cookie | Settings; invalid current/new 400 |
| GET /customers | A | Page; search or phoneNumber or name | Page of Customer | Directory, form suggestions; explicit phone filter uses phone validator |
| POST /customers | A | name optional ≤100, phoneNumber exactly 11 digits starting 09 | 201 Customer | Directory; duplicate phone 409 |
| GET /customers/:id | A | Positive ID | Customer | Detail lookup contract; direct caller not required by directory |
| PUT /customers/:id | A | ID and create fields | Updated Customer | Customer drawer; missing 404, duplicate 409 |
| GET /customers/:id/transactions | A | ID, Page, optional from/to instants, type/status | Page of Tx | Customer drawer; missing customer 404; type/status handling differs from main list |
| GET /transactions/fee-preview | A | Positive amountCentavos | amountCentavos, feeCentavos | New Transaction, server fee estimate |
| POST /transactions | A,K | type, amountCentavos, feeMode, required trimmed referenceCode ≤100, optional notes ≤4000, customerId and phoneNumber must match if supplied | 201 Tx | Form; missing customer 404, duplicate ref/insufficient float 409 |
| GET /transactions | A | Page, from/to valid ordered instants, type, status, customerId, search ≤200 | Page of Tx, newest first with ID tie-break | Listing, dashboard, reports/print; invalid enum/range 400 |
| GET /transactions/:id | A | Positive ID | Tx | Transaction details, read-only report drill-down |
| POST /transactions/:id/void | A | Positive ID, trimmed reason 1–2000 | Updated Tx | Details; already voided or inverse would overdraw 409 |
| GET /balances | A | None | cashCentavos, gcashCentavos, combinedCentavos | Balances; replay expected float |
| GET /balances/opening | A | None | id, opening cash/GCash, initializedBy, createdAt | Legacy read; absent singleton 404 |
| GET /balances/fundings | A | Page | Page of Funding | Additions tab, size 8 |
| POST /balances/fundings | A,K | account CASH/GCASH, positive amountCentavos, optional notes ≤2000 | 201 Funding | Compatibility addition; current form uses adjustments |
| GET /balances/adjustments | A | Page | Page of Adjustment | Adjustments tab, size 8 |
| GET /balances/adjustments/:id | A | Positive ID | Adjustment | Available single-record read |
| POST /balances/adjustments | A,K | account, adjustmentType ADD/DEDUCT, positive amountCentavos, trimmed reason 1–2000 | 201 Adjustment | Adjust balance; overdraft/unsupported resulting balance 409 |
| GET /balances/transfers | A | Page | Page of Transfer | Balance history, size 8 |
| GET /balances/transfers/:id | A | Positive ID | Transfer | Single-record read |
| POST /balances/transfers | A,K | direction CASH_TO_GCASH/GCASH_TO_CASH, positive amountCentavos, optional notes | 201 Transfer | Balance form; insufficient source 409 |
| POST /balances/transfers/:id/reverse | A,K | ID, nonblank reason | 201 opposite Transfer with reversalOfId | History; missing 404, already reversed, reversing reversal or insufficient source 409 |
| GET /balances/reconciliations | A | Page | Page of Reconciliation | History, size 5 |
| POST /balances/reconciliations | A,K | nonnegative actualCashCentavos/actualGcashCentavos, optional notes | 201 Reconciliation | Balance count form |
| GET /reports/today | A | None | businessDate, earningsTodayCentavos, transactionCountToday, transactionVolumeTodayCentavos, earningsByType, expected balances, latestReconciliation, recentTransfers | Dashboard, Reports |
| GET /reports/earnings | A | from/to YYYY-MM-DD inclusive, ordered; groupBy day/month/year (day default) | groupBy, from, to, periods with periodStart, earningsCentavos, transactionCount, byType | Dashboard and Reports; validate dates before formatting, cap range |

**Response vocabulary.** Customer contains id/name/phoneNumber/createdAt. Tx adds customer identity, createdBy, type, amountCentavos, feeCentavos, feeMode, status, referenceCode, notes, createdAt, voidedAt and voidReason. Funding includes account/amount/notes/addedBy/time. Adjustment adds action/reason/creator and four before/after account values. Transfer adds direction/source/destination, note, creator, reversal reference and both snapshots. Reconciliation gives expected/actual/signed difference/status per account, performer, time and notes. Per-type report entries give type/count/earnings; the weekly API has no transaction-volume field.

**Compatibility.** Retain legacy funding/opening reads until consumers and historical data are inventoried. Add a reversal-status projection and separate lightweight summaries only as additive changes. Use one transaction DTO mapper for listing, customer history and details. Report consumers should continue using separate count, volume and earnings fields.

## Database and integrity

The source of truth reviewed here is SQL migrations 001–003. No live schema inspection, sampled customer records, migration execution or provider administration was performed.

```mermaid
erDiagram
  admins ||--o{ transactions : records
  customers o|--o{ transactions : identifies
  admins ||--o| opening_balances : initializes
  admins ||--o{ balance_fundings : adds
  admins ||--o{ balance_adjustments : adjusts
  admins ||--o{ balance_transfers : transfers
  balance_transfers o|--o| balance_transfers : reverses
  admins ||--o{ balance_reconciliations : reconciles
  admins ||--o{ idempotency_records : scopes
  balance_ledger_lock {
    smallint id PK
  }
  login_attempts {
    bigint id PK
    varchar username_key
    timestamptz attempted_at
  }
```

login_attempts stores supplied identity/IP keys independently, including failed attempts for unknown usernames. The lock row synchronizes the ledger through a query rather than a foreign key.

| Entity | Keys, defaults and constraints | Assessment |
|---|---|---|
| admins | Identity BIGINT PK, unique nonblank username, required hash, timestamps, nonnegative auth_version default 0; update trigger stamps updated_at | Supports revocation across sessions. No roles or tenant dimension |
| customers | Identity PK, nullable name ≤100, required nonblank phone, timestamp, unique normalized phone expression, index on name | API imposes stronger 09/11-digit format. Joins show current customer identity |
| transactions | Identity PK, optional customer FK, required creator FK, positive amount, nonnegative fee, service/mode/status enums, completed default, timestamp, optional notes/proof path; unique partial index on non-null reference | API requires reference; historic nullable references can exist. No void actor. PostgreSQL CHECK accepts UNKNOWN, so requiring nonblank void_reason should explicitly require non-null for direct writes |
| opening_balances | Singleton id=1, nonnegative BIGINT accounts, admin FK and time | Legacy snapshot optional; absence represents zero opening |
| balance_ledger_lock | Singleton smallint PK, inserted by migration | Correct serialization requires row to exist; verify presence at deployment |
| balance_fundings | Identity PK, account, positive amount, creator FK, optional notes and time | Full audit field set for additions but no immutable trigger like adjustments |
| balance_adjustments | Identity PK, account/action enums, positive amount, reason 1–2000, four nonnegative snapshots, arithmetic delta checks, admin FK, timestamp | UPDATE/DELETE prevention trigger. Best example of domain checks shared between API and schema |
| balance_transfers | Identity PK, distinct accounts, positive amount, four nonnegative snapshots, self-FK unique for reversal, admin FK and timestamp | DB checks conservation. Exact per-account change and reversal eligibility rely partly on service logic |
| balance_reconciliations | Identity PK, expected/actual nonnegative for each account, signed differences checked in SQL, admin FK and timestamp | Captures counted discrepancy without posting a correction |
| idempotency_records | Identity PK, unique (admin,operation,key), required request hash, nullable response text, time | Same DB transaction persists final response. Cached responses can duplicate customer data |
| login_attempts | Identity PK, username/IP keys, succeeded default false, timestamp; partial indexes on failed username/time and IP/time | Set access and retention for operational data |

Foreign keys typically use PostgreSQL's default NO ACTION; no application customer deletion workflow surfaced. This protects referenced parents but does not create a universal immutable journal. Service writes are parameterized. Review actual DB grants before making statements about direct-write exposure or orphaned/corrupt rows.

**Migration workflow.** 001 creates the base schema including funding and lock; 002 uses IF NOT EXISTS and conflict-safe singleton insertion for earlier baselines; 003 adds adjustment history and immutability. IF NOT EXISTS does not validate existing column definitions. Schema history, deployed version, RLS, backups and grants are unknown. Verify checksums and constraints on a restored copy. Keep all three migrations.

**Query shapes.** Transaction indexes cover time, customer, status and type. History includes DESC timestamp/id ordering. Simple name/index lookups differ from lower/substring searches. Funding and adjustment histories have descending time/id indexes. Measure cost of combined status/date filters, full ledger reads and deep offsets before adding duplicate indexes.

## Financial correctness and reporting

The backend accepts integer centavos and converts with BigInt, rejects unsafe JSON numbers and enforces the PostgreSQL signed BIGINT input range. jsonMoney emits a JSON number when safe, otherwise a string. Browser money formatting uses integer division and remainder. Fee parameters are positive server configuration. With default step 50,000 and rate 500 centavos, fee = ceil(amount/50,000) × 500. At ₱500.00 this gives ₱5.00; at ₱500.01 it gives ₱10.00. Preview and posting use the same helper. The database stores the actual fee, preserving old postings when configuration changes. See backend/src/utils/money.js:1 and modules/balances/ledger.js:25.

Let A be the face amount and F the stored fee. On top: P=A+F, R=A. Deducted: P=A, R=A−F, requiring A>F. The sum of changes in both float accounts is F for each completed service.

| Event and input | Validation, processing, persistence | Cash / GCash effect and observable result |
|---|---|---|
| Cash In / Load, A, mode, ref, optional customer | Server validates type, positive A, reference, customer match, funds and keyed payload. Insert completed transactions row within transaction | +P / −R. At A=₱100 on top, cash +105 and GCash −100. Returns Tx, duplicate reference rejected |
| Cash Out, same inputs | Same handler, stored F and status | −R / +P. With ₱100 deducted, cash −95 and GCash +100. Insufficient physical cash rejected |
| Legacy opening | Existing singleton with initialized_by; no current create endpoint | Initial cash and GCash or zero; no earnings |
| Funding, account and positive A | K, account, optional note. Lock and insert balance_fundings | Selected account +A, other unchanged; no fee. Upper range is not checked against total float on this path |
| Adjustment, account, ADD/DEDUCT, A, reason | Validate, lock, replay, apply signed amount, reject negative/over-range, insert snapshots and actor | One account ±A, returns immutable history record. Fee reports exclude it |
| Transfer, direction and A | Lock, compute before/after, reject negative, append transfer, commit keyed response | Cash→GCash: −A/+A; reverse direction opposite. Combined float unchanged |
| Reverse transfer, original ID and reason | Lock original, reject reversal-of-reversal, previous reversal or insufficient destination funds. Insert compensating transfer linked to original | Opposite deltas exactly once, new actor/time/reason. Original remains visible |
| Void, Tx ID and reason | Lock ledger and Tx, require completed, subtract its delta from current balances, reject negative, update status/time/reason | Original fee and amounts retained in row; subsequent balance and earnings reads exclude it. Repeating returns conflict. Actual voiding admin missing |
| Reconcile, counted cash/GCash, optional note | Require nonnegative counts. Lock, replay, compute actual−expected and store both expected/actual pairs and actor | No balance movement. Difference <0 shortage, >0 excess, 0 balanced |
| Report | Filter completed transactions within Manila half-open UTC bounds. Sum stored fees/counts by type. Today also sums face amounts | Volume is face amount, earnings are fees. No addition/transfer/reconciliation earns fees |

**Replay and failure semantics.** expectedBalances reads opening, funding, adjustments, completed services and transfers. This computes current net positions. It does not reconstruct the intermediate position at every historic timestamp. A void can therefore pass after a later top-up even if a chronological replay without the voided service would have shown an earlier shortfall. Confirm the intended backdating policy before changing behavior. Historical adjustment and reconciliation snapshots reflect what was known when posted. Retrospective reporting can change after a void; distinguish an as-of close from a current corrected report.

**Concurrency and retries.** Financial writes use one database client and the singleton ledger lock. Two requests spending the same funds should serialize, with the second seeing the committed first. A partial write and its keyed response roll back together. Same key/hashes return cached results; changed payload conflicts. Void uses row status/locking as its duplicate-mutation guard, not cached response replay. A refresh can discard browser keys. Unique external reference provides a second guard for service creation; transfers have no equivalent external reference. Test failure after commit and before response without guessing whether to resubmit.

**Read consistency example.** A balance reader reads adjustments before a cash top-up commits; a service consuming that top-up then commits before its transactions query. The reader can include the spend and miss its prerequisite. This is a possible read anomaly from separate pool queries, not evidence of a persisted negative account. Single-statement aggregates or one read-only repeatable-read snapshot would give a coherent answer.

**Precision limits.** Browser input bounds each amount to MAX_SAFE_INTEGER. Adding a fee to a near-limit amount can exceed that range. Variance calls Math.abs on a potentially string-encoded BIGINT before formatting. For example the absolute value of the string 9007199254740993 rounds to 9007199254740992 as a Number. These are display/preview issues. Separately, replay applies an upper-bound test to intermediate adjustment totals before accounting for prior service outflows, so near the BIGINT boundary even a valid chronological event sequence needs explicit range-policy tests.

**Reporting and printing.** reports/router.js:11–12 uses businessDate in Manila, daily/monthly/yearly buckets, completed filters and zero-filled periods. Dashboard requests a seven-day range and a time-filtered history slice. Transactions listing includes voids unless filtered. Reports' weekly total aggregates each day's counts and fees once. Per-service volume is absent from earnings responses; daily printing derives volume from actual completed rows. reportData.js checks IDs for duplication, day, status, counts and per-service fees on every collected page. PrintPreview compares today's prepared volume when an independent today summary exists. Daily/weekly UI detects certain disagreements and disables affected print paths. Weekly print derives from aggregate reports; no transaction-level reconciliation for every day is implied. Chart coordinates use Number for visualization; exact tooltip/printed amounts use centavos. A changed record between independently fetched pages can still lead to a different snapshot; matching count and fees alone cannot establish historical immutability.

Earlier workflow verification in this chat exercised a 105-record daily preview, a 5-page Chromium PDF, a failed page and a totals discrepancy with fixtures. The current 24 automated tests do not repeat those checks. Add controlled month/year, Manila midnight, late void, zero day, stale date and immutable-close cases. Reports use appropriate unavailable/error states in their normal fetch paths, while the shared money formatter defaults malformed/missing input to zero; validate DTOs at the boundary before formatting.

## Defensive security and privacy review

**Assessment boundary.** Source/configuration review, tests and npm registry metadata only. No production probing, session collection, live permission changes or bypass testing. OWASP ASVS informed the control categories. Deployment-level verification is still required. [OWASP ASVS](https://owasp.org/projects/asvs)

| Control | Observed evidence | Residual question / verification |
|---|---|---|
| Passwords and account lifecycle | bcrypt, bootstrap cost 12, password change verifies current password, rejects reuse, enforces confirmation and byte limits. Recovery is an operator script. auth/router.js:19, password.js, scripts/reset-admin-password.js | Who may run recovery and how is it recorded? Check named accounts, backup access and credential rotation |
| Auth and session | HS256 algorithm allowlist, issuer and expiry verification, DB lookup per protected request, one-day HttpOnly Strict cookie and secure production default. Logout/password change increments auth_version. middleware/auth.js:7, auth/router.js:34 | Revokes other sessions for the same account too. Browser's logout error handling can clear local identity before server revocation is known |
| Authorization | app.js mounts requireAuth on each financial/customer/report router. Auth endpoints enforce protection individually. No public signup, user-management or per-action permissions | Full administrator access is a deliberate trust assumption. Get owner sign-off or define cashier/supervisor rights before sharing access |
| CSRF/CORS | CSRF cookie/header comparison on unsafe methods with login exception. Credentialed allowed origins, Strict cookies, Helmet, bounded JSON body. Production config rejects non-HTTPS origins and disabled DB TLS | Validate deployed origin, cookie flags, proxy-hop count, frontend response headers and credential handling in staging |
| Authentication throttling | IP limiter and persistent recent failed username count; generic bad-credential answer, dummy hash comparison | Confirm trusted proxy topology, multi-instance limiter behavior, lockout support and privacy retention |
| Injection and output | Bound SQL parameters for values; report grouping interpolates allowlisted alternatives; ordinary React text escaping. Report prints omit phone/notes and individual weekly rows | Type/length checks vary by route; perform validation tests. Shell-generated test fixtures and a code inspection are not a penetration test |
| Operational secrets | Zod config validates key length, paired bootstrap values, CA/TLS coherence. pg verifies TLS certs when SSL enabled; no client database credential needed | Running configuration, secret-store grants, rotation, browser storage policy and PostgreSQL grants unknown. No secret values copied |
| Logs and sensitive data | Structured 500 logs include raw error message and path; customer phones, free text and references exist in DB and some idempotency responses. login_attempts stores IP/username | Review sanitized example logs, limit readers and retention, ensure exports, PDFs and backups have named owners |
| Dependency metadata | Full npm audit on both lockfiles via official registry. Backend 0; frontend 4 affected package entries (1 critical, 3 moderate): @eslint/config-array, cross-spawn, eslint, minimatch. Frontend --omit=dev returned 0 | Finding SEC-01. Identify advisory chain and patched compatible versions; rerun lint/build/audit before accepting a release. Counts include transitive/metavulnerable packages, not four demonstrated application exploits |

**Personal information.** Collect optional customer identity only when operationally needed. Define a purpose and retention owner for directories, historical joins, login records, logs, cached responses, printed reports and backups. Record how access, correction and disclosure requests are handled while preserving the evidence for financial corrections. The Philippine Data Privacy Act calls for transparency, legitimate purpose, proportionality and appropriate safeguards. Establish notice, lawful processing basis and retention with the responsible privacy officer; this review did not determine legal compliance. [National Privacy Commission, RA 10173, sections 11 and 20](https://privacy.gov.ph/data-privacy-act/)

Priority operational evidence: deployed admin and database privilege matrix, intended proxy/origin topology, redacted configuration attestation, restoration test, runbook for suspected disclosure, and authenticated route tests against an isolated environment.

## Prioritized technical findings

Review date 2026-12-07. Paths are repository-relative, line numbers refer to the working tree. A code-confirmed behavior does not imply an observed production incident. Efforts are rough developer-days including tests, excluding external approvals. No P0 incident or confirmed unauthorized financial mutation was established. Vendor advisory severity is tracked separately from project impact.

| ID / priority / class | Source and evidence; current behavior and cause | Expected behavior, impact and recommended resolution | Effort / dependency / confidence and verification |
|---|---|---|---|
| FIN-01 P1 audit defect | backend/src/modules/transactions/router.js:54; backend/migrations/001_initial_schema.sql:28. Creation records created_by; void writes only status, voided_at and void_reason. | A manager must distinguish the original cashier from the correcting admin. Persist authenticated void actor atomically with status, expose in history, mark legacy actor unknown. | 2–3d; additive migration and actor policy; high, source confirmed |
| FIN-02 P1 consistency risk | backend/src/modules/balances/ledger.js:36 and balances/router.js:18; reports/router.js:11. Multi-statement reads through the pool, independently committed events. | Balance/reports can describe no single committed instant. Use coherent read snapshots; add interleaved-reader test and compare money after each commit. | 2–4d; PostgreSQL fixture; high on implementation, anomaly not runtime-tested |
| REL-01 P1 assurance gap | backend/tests/domain.test.js:1, password.test.js:1, production-config.test.js:1; backend/src/database/pool.js:11. Unit checks do not run real locking, rollback, migration sequence or duplicate requests. | Two writers and timeout recovery must have verified outcomes before financial release. Add disposable DB tests and CI release gate. | 3–6d; isolated PostgreSQL and CI; high, test inventory/execution |
| OPS-01 P1 operational evidence gap | backend/README.md:11; backend/src/server.js:6; backend/src/app.js:21. Connectivity check and manual migrations, no version gate or evidenced restore rehearsal. Working tree differs from HEAD. | Reproduce exact build from reviewed sources; attest schema, DB role, environment segregation, backup and timed restore before rollout. An external backup may already exist. | 2–5d; operator and staging access; high on repo, external state unknown |
| SEC-01 P1 build-chain risk | frontend/package-lock.json:1. Registry reported critical/moderate entries on full tree and zero on production-only tree. | Tooling processes project inputs during build/CI. Triage dependency paths, update compatible lockfile in a separate change, verify audit + build. | 0.5–2d; registry/release CI; high, measured metadata, exploitability unassessed |
| FIN-03 P2 workflow defect | frontend/src/pages/Balances.jsx:40,143–144. Transfer and reconciliation notes bind to one state and either success clears it. | Each posted event should contain the note for its own form. Separate drafts and reset only committed form. Wrong notes reduce audit quality. | 0.5d; browser test; high, source confirmed |
| REL-02 P2 recovery defect | frontend/src/pages/Balances.jsx:100,119; backend/src/utils/idempotency.js:12. Transfer/reconciliation keys survive failed attempts while inputs can change. | Identical retry should replay. A changed payload can repeatedly return 409 until remount. Bind key to confirmed draft; require checking history after ambiguous writes before starting a new intent. | 1–2d; lost-response fixture; high, source traced |
| FIN-04 P2 precision defect | frontend/src/components/ui/BalanceFields.jsx:6 and pages/TransactionForm.jsx:37. Numeric absolute value and Number addition at the safe-integer boundary. | Display signed difference and customer totals exactly over supported range. Use exact integer operations through final formatting; add digit-string and overflow tests. | 1d; agreed limits; high, arithmetic analysis |
| UX-01 P2 misleading reversal state | frontend/src/pages/Balances.jsx:163; backend/src/modules/balances/router.js:49. UI finds reversals only in current page; server checks all rows. | Operator can see Reverse for an already reversed event. Return authoritative reversal reference/eligibility with each row; retain server guard. | 1–2d; additive DTO; high, source confirmed |
| FE-01 P2 stale-results risk | frontend/src/pages/Transactions.jsx:23; components/customers/CustomerDetails.jsx:35. List loads lack cancellation/sequence gating. | Older filters/page may win after a slower response. Abort or ignore superseded loads; retain data only for matching query. | 1–2d; delayed API fixture; high on path, order-dependent outcome |
| API-01 P2 validation defect | backend/src/modules/reports/router.js:8,12; balances/router.js:46,50. Date formatting can throw on invalid input, range has no practical cap, optional notes can reach string methods before type checks. | Return consistent bounded 400s for malformed inputs; define suitable reporting limits; avoid turning client errors into generic 500s. | 1–2d; contract tests and operator range needs; high, static |
| PERF-01 P2 scaling risk | backend/src/modules/balances/ledger.js:36; balances/router.js:46. Full replay on critical path while writes serialize. | Measure at 1k/10k/100k and choose an aggregate/checkpoint only if required. Queue length and DB traffic may dominate under load. | 2–4d measurement; representative fixtures; high on complexity, latency unmeasured |
| AUTH-01 P2 reliability/security UX | frontend/src/context/AuthContext.jsx:31; pages/Settings.jsx:51. Local sign-out clears user even when logout request fails; navigation proceeds. | Tell user when server logout cannot be confirmed, support retry, and avoid suggesting a shared workstation is signed out. | 1d; network failure fixture; high, static |
| DEP-01 P2 deployment risk | frontend/vercel.json:2; frontend/vite.config.js:15. API prefix rewrites share paths with client screens. Dev proxy distinguishes HTML navigation; deployment file lacks equivalent explicit handling. | Refreshing /transactions should return HTML while JSON requests reach API. Verify on staging, amend routing only if deployment fails. | 1d; stage routing; medium, deployed behavior unverified |
| UI-01 P2 accessibility debt | frontend/src/components/ui/Modal.jsx:4; frontend/src/styles/shared/tables.css:1. Custom modal has Escape handler but no focus trap/restore; native dialogs coexist. Repeated table styles depend on cascade. | Keyboard focus should stay in active modal and return to trigger. Consolidate behavior first, snapshot styles before removing duplicates. | 2–3d; keyboard regression tests; high, source confirmed |
| DOC-01 P3 documentation | backend/API.md:19; docs/architecture/LEGACY_AND_CLEANUP.md:5. Older material describes two migrations and omits adjustment endpoints. CSRF/login/health documentation also differs from app mounts. | A clean setup should identify 003, exact contracts and public route exceptions. Align docs and add root navigation. | 0.5–1d; route inventory; high, static |

## QA evidence and proposed test matrix

### Executed on the audit checkout

| Command and scope | Result |
|---|---|
| backend npm test | 14 passed, 0 failed. Domain fee/centavo checks, deltas, funding/adjustments, hashing, phone rules, password policy/versioning, production configuration |
| frontend npm test | 10 passed, 0 failed. Peso conversion/formatting, Philippine phone rules, Axios timeout, nonresponse and status handling, key generation |
| frontend npm run lint | Exit 0 |
| frontend npm run build, output redirected to a new temp folder | Exit 0, 2,573 modules, JS 801.49 kB/239.23 kB gzip; Vite chunk-size warning |
| npm audit registry checks | Results in SECURITY_REVIEW; frontend full-tree exit 1 indicates advisory matches |

The DB connection/startup path can bootstrap an administrator. It was deliberately excluded from this investigation. No real ledger operations, login attempts or live schema checks. No committed CI pipeline, DB integration suite, component suite or browser regression suite surfaced. Unit test names/counts are evidence for the tested cases only. Separate incident-free prior UI demonstrations do not replace repeatable tests. No load test, WCAG conformance test, penetration test or recovery run was executed here.

### Proposed scenarios

Use a disposable database with dedicated credentials and all migrations, fixed clock/Manila fixtures, fake names and external references. Require an explicit test target before creating or resetting schemas. Run through normal authenticated API paths. The priorities below are **test execution priorities**, not newly discovered P0 defects.

| Priority | Scenario and preconditions | Observable pass criterion | Type |
|---|---|---|---|
| P0 | Both fee modes × all three services, sufficient opening floats | Exact debit/credit and fee; sum of deltas = stored fee; UI confirmation equals DB | Domain + API/DB |
| P0 | Two admins spend the same remaining float simultaneously | At most one succeeds when only one can be funded; nonnegative balance, no orphan key | Concurrent DB integration |
| P0 | Two simultaneous identical keys and same actor/payload | Single event, equal cached responses; changed payload returns 409; separate actor scope works | API/DB |
| P0 | Error after key reservation/before insert, after insert/before commit, and lost HTTP response after commit | Full rollback before commit; identical retry after commit returns original event once | Fault-injected integration |
| P0 | Missing session, expired session, logout and password change | All protected routes reject invalid sessions, CSRF mismatch rejects mutation, version revocation verified across tabs | HTTP integration |
| P1 | Two refs identical, with same/different keys; normalization boundaries | One posted Tx and meaningful conflict/replay; document reference case and whitespace policy | API/DB |
| P1 | Fund, deduct, transfer, reverse and try second reverse on a later page | Conservation, snapshots, one opposite event, correct actor and original reference; second attempt conflicts | Integration + UI |
| P1 | Void after income and subsequent spending; second admin performs void | Correct inverse or 409, actor/time/reason captured, reports exclude void; repeated attempt cannot double-reverse | Integration |
| P1 | Reconcile lower/equal/higher counts, then correct discrepancy explicitly | Signed differences correct, no cash movement on reconciliation, separate adjustment audit | Integration |
| P1 | Reader overlaps committed funding and posting | Every read agrees with an actual committed ledger snapshot | Concurrency |
| P1 | Date just before/at Manila midnight, month/year/leap boundary, void and day without activity | Inclusive business days and exclusive upper transaction bound agree across reports; funds/volume/fees remain separate | DB + UI |
| P1 | Daily print of 105 completed records, duplicate ID or missing page, failed fetch | All pages counted once or final print disabled; weekly totals match daily rows; private notes/phones absent | Browser + API |
| P1 | Deploy candidate from clean source and restore backup to isolated DB | Migrations, actors, hashes, balances and representative reports reconcile; measured recovery time documented | Operational rehearsal |
| P2 | Change search rapidly with delayed replies, timeout and failed logout | Latest filters visible, actionable error and truthful session state, no inadvertent duplicate submission | Browser |
| P2 | Large numeric strings and fee threshold ±1 centavo | Exact output throughout, no Number rounding in variance/confirmation | Unit |
| P2 | Mobile, keyboard-only, zoom, long reason/ref and 20-row table | No inaccessible actions, keyboard trap or page overflow; focus restores, row and modal actions accessible | Browser + manual AT |
| P2 | 1k/10k/100k rows under mixed reads/writes | Baseline latency, rows visited, lock wait, print memory and acceptable owner-defined service targets | Performance |

## Prioritized improvement roadmap

Estimates are engineering planning ranges, not commitments. Each phase should deliver a reviewed change with a reproducible test. References below map to the source locations and evidence in [the findings register](#prioritized-technical-findings).

| Phase / priority | Task and affected scope | Benefit and acceptance criterion | Effort, dependency and risk |
|---|---|---|---|
| 1 / P1 | Establish isolated DB fixture and release baseline (REL-01, OPS-01). backend migrations/tests, build and deployment config | Fresh checkout builds; migrations 001–003 verified; disposable DB cannot resolve to the live ledger; record artifact hash/schema version | 2–3d, dedicated credentials and operator. A misidentified target is the principal risk |
| 1 / P1 | Record voiding actor atomically (FIN-01), review privileges and named accounts | Existing records remain readable; legacy actor displayed as unknown; two-admin test proves creator and voider distinct | 2–3d, migration review/restore rehearsal. Avoid inventing historical actors |
| 1 / P1 | Triage and remediate build dependency advisories (SEC-01) | No unresolved high-impact advisory without documented disposition; lint, tests and build pass from lockfile | 0.5–2d, package compatibility and CI. Tooling updates can change lint or build behavior |
| 2 / P1 | DB integration gates and coherent read model (FIN-02, REL-01) | Conflicting writes serialize, rollback leaves no partial state, cached replay is exact, independent readers return valid snapshots | 3–6d, phase 1 fixture. Measure snapshot lifetime and transaction isolation overhead |
| 2 / P2 | Separate balance form drafts and fix ambiguous retry UX (FIN-03, REL-02, AUTH-01); correct extreme-value presentation (FIN-04) | Edited reason stays in correct form, retries distinguish same/changed intent, totals exact at boundaries, failed sign-out visibly unconfirmed | 2–4d, controlled lost-response tests. Never silently generate a fresh financial key after ambiguous success |
| 2 / P1 | Verify staging restore, deep links, secrets and rollback (OPS-01, DEP-01) | Signed deployment checklist with timed restore, known test/prod targets, UI/JSON routing checks, health and readiness results | 2–5d, hosting/DB owners. Rollback plan must preserve new legitimate financial entries |
| 3 / P2 | Extract transaction DTO mapper and typed request parsing; align validation and reversal projection (API-01, UX-01); document routes/operations (DOC-01) | Customer and main Tx views agree; 400/404/409 consistent; original shows reversal even across pages; README covers migrations through 003 | 2–4d, contract tests. Preserve legacy fields, page sizes and status codes |
| 4 / P2 | Measure ledger/query cost and add permanent report/browser regressions (PERF-01, FE-01) | Datasets and traces for 1k/10k/100k; latest response wins; multi-page print verified; introduce an optimization only if thresholds justify it | 3–6d, fixtures and owner-defined targets. Checkpoint drift is a new financial risk |
| 5 / P2 | Unify modal focus behavior, reduce CSS duplication incrementally (UI-01) | Keyboard and mobile tests pass for login, confirmation, history and adjustments. Preserve brand, statuses and accessible numeric tables | 2–3d, baseline screenshots and manual keyboard pass. Cascade changes can affect unrelated pages |
| 6 / P3 | Evaluate end-of-day close or cashier/supervisor roles only if operations require them | Owner identifies individual users, approval limits, correction policy and discrepancies a close must preserve; pilot behind explicit authorization | Discovery 1–2d each; implementation estimate after policy decision. Historical close/versioning and authorization add ongoing maintenance |

### Business choices

Prioritize correction attribution, reliable balances and recovery: high operational value with bounded scope. Existing customer history, reconciliation history and daily/weekly printable reports already meet important needs. Adding a second export format has modest benefit unless accounting staff identify an actual import workflow; it increases data-disclosure and support costs. A signed end-of-day snapshot could make retrospective voids explainable, but requires defined cutoff, late correction policy and retention. Shared-account operation undermines actor attribution: individually identified staff and explicit roles provide value when a real division of duties exists. Defer general-purpose dashboards and infrastructure replacement.

### Release decision

Next sprint: select the reproducible release candidate, build the isolated fixture, prove duplicate/rollback/concurrency cases, attribute corrections, and rehearse recovery. Keep the current two-account ledger, reference uniqueness, integer representation, server-derived fees and existing workflows. Reassess go-live after release evidence includes operator sign-off on the trust model, actual deployment controls, restoration and reviewed known limitations. No implementation is authorized by this assessment.
