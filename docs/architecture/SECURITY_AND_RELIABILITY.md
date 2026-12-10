# Security and reliability

Status labels below refer to source inspection, not a penetration test or live-host verification.

| Control | Status | Evidence / boundary |
|---|---|---|
| Admin-only routes | Implemented in source | `requireAuth` wraps customer, transaction, balance, report routers; `/auth/me` and session operations also require it where applicable. `/health`, CSRF, and login are public by design. |
| Password storage | Implemented in source | bcrypt cost 12 for bootstrap/change; login bcrypt comparison. No plaintext password stored by schema. |
| JWT | Implemented in source | HS256, explicit issuer, one-day expiry, HttpOnly cookie; DB `auth_version` checked each protected request. Deployment values not independently audited. |
| Cookie flags | Implemented in source | HttpOnly auth cookie; Secure in production by default; SameSite Strict; path `/`. Browser behavior on deployed domains should be tested. |
| CSRF | Implemented in source | Random 32-byte base64url token; readable CSRF cookie plus matching custom header; timing-safe compare; mutating requests enforced except login. End-to-end deployed browser behavior observed by user only; not tested in this task. |
| Login throttling | Implemented in source | IP rate limiter (20 requests / 15 minutes) and DB-backed threshold of five failed attempts per normalized username per 15 minutes. Error and expiry behavior follows handler. |
| SQL injection resistance | Implemented in source | User-supplied values passed as PostgreSQL parameters. Report date grouping only interpolates allowlisted values. Requires continued review of future SQL. |
| Input validation | Implemented in source | Zod for environment; route-level checks plus exact integer money, ID/page/date/phone helpers. Not a universal request-schema framework. |
| Error responses | Implemented in source | Generic 500 message; structured logs only code/path. DB conflict mapping for duplicate/FK/check failures. No credential fields intentionally logged. |
| Idempotency | Implemented for key mutations | Required header, stable payload hash, unique scope by admin+operation+key, response stored in same SQL transaction. Transaction void does not use idempotency in current handler. |
| Atomicity/locking | Implemented in source | Transaction helper with rollback; ledger mutex row locked `FOR UPDATE`; transaction row lock during void. No concurrency/load test run here. |
| TLS to Supabase | Implemented configurably | Production requires `DATABASE_SSL=true`; pool sets `rejectUnauthorized:true`; optional CA file. Actual live CA and host trust status require Render/Supabase runtime logs, not this source review. |
| CORS | Implemented in source | Credentialed requests only for configured exact origins; production validates HTTPS origin syntax. Deployment values not inspected. |
| Secrets | Template/config practices present | `.env.example` templates and ignore rules; actual local/host secret values were not read. Git history/audit not conducted as part of this documentation task. |
| Health endpoint | Implemented | `/health` returns server status; it is not a live DB health probe. Startup DB query fails process if DB is unavailable then. |

## Reliability observations

- PostgreSQL constraints duplicate important invariants (unique phone/reference, valid type/status/fee mode, nonnegative amounts, transfer conservation, reconciliation arithmetic).
- Integer centavos plus `BigInt` avoids floating point calculations in the backend.
- Idempotency makes supported financial requests safe against repeated delivery when caller reuses a key.
- Vercel rewrites preserve same-origin browser API paths; Render may sleep on free tier (hosting behavior, not app code). Initial request can be delayed after idle.
- Startup performs a database query and optional admin bootstrap. The health endpoint alone does not prove DB readiness after startup.

## Gaps / not verified

- No source tests, frontend build, live API requests, schema introspection, security scan, browser cookie test, or concurrency test was run for this docs-only task.
- No live Supabase schema/migration history was inspected, and no database was contacted.
- No backup/restore procedure was established in this inspection.
- No role/permission system beyond a single administrator role appears in the inspected model.
- Deployed environment values and the exact current Render/Vercel deployment revision were not read.
- `proof_image_path` exists in schema, but a complete upload/storage lifecycle was not established from inspected code.
