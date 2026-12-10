# Database architecture

## Connection and migration model

The backend uses `pg.Pool` in `backend/src/database/pool.js`, with `DATABASE_URL`, pool size, and SSL settings from validated environment configuration. When configured, `DATABASE_SSL_CA_FILE` is read as a CA bundle and TLS peer verification remains enabled. The backend startup issues `SELECT 1`; it does not apply migrations. No live database was queried for this documentation.

Checked-in schema history consists of `backend/migrations/001_initial_schema.sql` and `002_balance_fundings.sql`. Migration 001 creates the full initial schema including funding and lock objects; 002 uses `IF NOT EXISTS` to add/ensure funding and lock objects for older installs. These are current application SQL migrations, not Flyway migrations. No migration ledger table is defined here, so applied status cannot be inferred from files alone.

## ERD

```mermaid
erDiagram
  admins ||--o{ transactions : creates
  customers o|--o{ transactions : associated_with
  admins ||--o{ opening_balances : initializes
  admins ||--o{ balance_fundings : adds
  admins ||--o{ balance_transfers : creates
  balance_transfers o|--o| balance_transfers : reverses
  admins ||--o{ balance_reconciliations : performs
  admins ||--o{ idempotency_records : owns
  balance_ledger_lock {
    SMALLINT id PK
  }
```

The singleton lock row is infrastructure. It has no foreign keys. `transactions.customer_id` is nullable for walk-ins; `transactions.created_by` is required. The schema sets default FK delete behavior (no cascade), so referenced admins/customers cannot be deleted while dependent records exist unless rows are handled explicitly.

## Tables and notable columns

| Table | Key columns and purpose |
|---|---|
| `admins` | Identity `id`; unique username; bcrypt `password_hash`; timestamps; `auth_version` used to revoke JWTs; nonblank username check. |
| `customers` | Identity ID; nullable name; required phone; created timestamp; normalized phone unique index (strips spaces, parentheses, dots, hyphens); name index. |
| `transactions` | Identity ID; optional customer FK; required admin FK; type (`CASH_IN`,`CASH_OUT`,`LOAD`); positive `amount_centavos`; nonnegative `fee_centavos`; fee mode (`ON_TOP`,`DEDUCTED`); status (`COMPLETED`,`VOIDED`); GCash reference, notes, proof path, timestamps, void reason. Constraints guard deducted fees and void fields. Unique partial index for non-null reference; indexes on created time, customer, status, type. |
| `opening_balances` | Singleton ID constrained to 1; nonnegative cash and GCash integer-centavo amounts; required initializer admin; timestamp. |
| `balance_ledger_lock` | Singleton smallint key constrained to 1; row locked `FOR UPDATE` to serialize ledger mutations. Seeded with ID 1. |
| `balance_fundings` | Identity ID; account (`CASH`/`GCASH`); positive amount; required adding admin; notes/time; history index. |
| `balance_transfers` | Identity; source/destination; positive amount; notes/admin/time; before/after cash and GCash snapshots; nullable unique self-FK `reversal_of_id`. Checks distinct accounts, nonnegative balances, unchanged combined total. |
| `balance_reconciliations` | Identity; expected/actual/difference for cash and GCash; required performer; time/notes. Checks nonnegative expected/actual and difference arithmetic. |
| `idempotency_records` | Identity; required admin FK, operation, key, SHA-256 request hash, response JSON text, timestamp; unique per admin+operation+key and nonblank checks. |
| `login_attempts` | Identity; normalized username key, IP key, success flag, attempt timestamp; partial indexes for failed attempts by username/IP and time. |

All IDs and financial centavo columns use PostgreSQL `BIGINT`/identity unless noted. `TIMESTAMPTZ` is used for event timestamps. String choices are constrained with `CHECK` constraints rather than PostgreSQL enums.

## Balance model

Expected balances are calculated from the opening row (zero if absent), plus funding events, plus deltas from `COMPLETED` transactions, then transfers. A void marks a transaction `VOIDED`; its delta is excluded from the recomputation. Transfers move equal value between accounts and retain before/after snapshots. Reconciliation stores a point-in-time comparison; it does not itself alter opening balances or ledger events.

`feeFor(amount, step, rate)` rounds up to a fee step. For `ON_TOP`, payment is amount plus fee; for `DEDUCTED`, amount must exceed fee and received value is amount minus fee. `CASH_IN`/`LOAD` increase cash and decrease GCash; `CASH_OUT` decreases cash and increases GCash, with the fee mode determining each side's value. Exact formulas live in `backend/src/modules/balances/ledger.js` and tests.

Money is integer centavos; application arithmetic uses `BigInt` and JSON output is numeric only when safe, otherwise decimal digit text. This avoids binary floating-point money arithmetic.

## Atomicity and concurrency

Balance-affecting operations run within a database transaction. The singleton lock row is locked before deriving and writing expected-balance changes. The idempotency record is inserted/read/locked in the same transaction as the operation, so retries with the same payload can return a stored response and key reuse with a different payload conflicts. PostgreSQL constraints are a second line of defense.

This documentation is based on migrations and source only; it does not confirm live Supabase schema, row counts, migration application state, backups, or data.
