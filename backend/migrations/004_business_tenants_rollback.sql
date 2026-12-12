-- Rollback for 004_business_tenants.sql.
-- Review and run only against the intended database after taking a verified backup.
-- This restores the single-business schema while retaining financial ledger rows.
-- It removes only unverified generated registration accounts with no financial
-- history, then aborts on other extra accounts/workspaces or uniqueness conflicts.
-- It has not been run against any database.

BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '0';

DO $$
DECLARE
  business_count BIGINT;
  admin_count BIGINT;
  membership_count BIGINT;
  owner_admin_id BIGINT;
BEGIN
  SELECT count(*) INTO business_count FROM businesses;
  SELECT count(*) INTO admin_count FROM admins;
  SELECT count(*) INTO membership_count FROM business_memberships;
  SELECT admin_id INTO owner_admin_id
  FROM business_memberships
  WHERE role = 'OWNER' AND status = 'ACTIVE'
    AND business_id = (SELECT id FROM businesses LIMIT 1);

  IF business_count <> 1 THEN
    RAISE EXCEPTION 'Rollback stopped: expected exactly one business, found %.', business_count;
  END IF;
  IF membership_count <> 1 OR owner_admin_id IS NULL THEN
    RAISE EXCEPTION 'Rollback stopped: expected exactly one active owner membership for the sole business (found % memberships).', membership_count;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM admins WHERE id = owner_admin_id) THEN
    RAISE EXCEPTION 'Rollback stopped: the owner membership does not point to an administrator.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM admins a
    WHERE a.id <> owner_admin_id
      AND NOT (
        a.email IS NOT NULL
        AND a.email_verified_at IS NULL
        AND a.google_sub IS NULL
        AND a.username ~* '^acct-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        AND NOT EXISTS (SELECT 1 FROM business_memberships bm WHERE bm.admin_id = a.id)
        AND NOT EXISTS (SELECT 1 FROM transactions t WHERE t.created_by = a.id)
        AND NOT EXISTS (SELECT 1 FROM balance_fundings f WHERE f.added_by = a.id)
        AND NOT EXISTS (SELECT 1 FROM balance_adjustments x WHERE x.created_by = a.id)
        AND NOT EXISTS (SELECT 1 FROM balance_transfers x WHERE x.created_by = a.id)
        AND NOT EXISTS (SELECT 1 FROM balance_reconciliations r WHERE r.performed_by = a.id)
        AND NOT EXISTS (SELECT 1 FROM idempotency_records i WHERE i.admin_id = a.id)
      )
  ) THEN
    RAISE EXCEPTION 'Rollback stopped: an extra administrator is not a verified-safe pending registration account. Inspect accounts before proceeding.';
  END IF;
  IF EXISTS (SELECT 1 FROM admins WHERE id = owner_admin_id AND password_hash IS NULL) THEN
    RAISE EXCEPTION 'Rollback stopped: an administrator has no password hash; the legacy schema requires one.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM email_verification_challenges c
    WHERE c.admin_id = owner_admin_id
  ) THEN
    RAISE EXCEPTION 'Rollback stopped: a verification challenge exists for the owner account. Inspect it before continuing.';
  END IF;
  IF (SELECT count(*) FROM opening_balances) <> 1
     OR (SELECT count(*) FROM balance_ledger_lock) <> 1 THEN
    RAISE EXCEPTION 'Rollback stopped: expected one opening balance and one ledger lock row.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM customers
    GROUP BY regexp_replace(btrim(phone_number), '[[:space:]().-]', '', 'g')
    HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'Rollback stopped: duplicate normalized customer phone numbers prevent restoring the legacy global unique index.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM transactions
    WHERE gcash_ref_no IS NOT NULL
    GROUP BY gcash_ref_no HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'Rollback stopped: duplicate GCash references prevent restoring the legacy unique index.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM idempotency_records
    GROUP BY admin_id, operation, idempotency_key HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'Rollback stopped: duplicate idempotency keys prevent restoring the legacy unique constraint.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM balance_transfers
    WHERE reversal_of_id IS NOT NULL
    GROUP BY reversal_of_id HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'Rollback stopped: duplicate transfer reversals prevent restoring the legacy unique constraint.';
  END IF;
END $$;

-- Remove only pending generated accounts validated above. Their challenge rows
-- are removed by the challenge table's ON DELETE CASCADE foreign key.
DELETE FROM admins a
WHERE a.email IS NOT NULL
  AND a.email_verified_at IS NULL
  AND a.google_sub IS NULL
  AND a.username ~* '^acct-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  AND NOT EXISTS (SELECT 1 FROM business_memberships bm WHERE bm.admin_id = a.id)
  AND NOT EXISTS (SELECT 1 FROM transactions t WHERE t.created_by = a.id)
  AND NOT EXISTS (SELECT 1 FROM balance_fundings f WHERE f.added_by = a.id)
  AND NOT EXISTS (SELECT 1 FROM balance_adjustments x WHERE x.created_by = a.id)
  AND NOT EXISTS (SELECT 1 FROM balance_transfers x WHERE x.created_by = a.id)
  AND NOT EXISTS (SELECT 1 FROM balance_reconciliations r WHERE r.performed_by = a.id)
  AND NOT EXISTS (SELECT 1 FROM idempotency_records i WHERE i.admin_id = a.id);

-- Restore global customer uniqueness and the original customer indexes.
-- Remove the composite transaction reference before dropping its referenced key.
ALTER TABLE transactions DROP CONSTRAINT fk_transactions_business_customer;
ALTER TABLE customers DROP CONSTRAINT fk_customers_business;
ALTER TABLE customers DROP CONSTRAINT uq_customers_business_id;
DROP INDEX uq_customers_business_normalized_phone;
DROP INDEX idx_customers_business_name;
ALTER TABLE customers DROP COLUMN business_id;
CREATE UNIQUE INDEX uq_customers_normalized_phone_number
  ON customers (regexp_replace(btrim(phone_number), '[[:space:]().-]', '', 'g'));

-- Restore the original transaction/customer relationship and indexes.
ALTER TABLE transactions DROP CONSTRAINT fk_transactions_business;
ALTER TABLE transactions DROP CONSTRAINT uq_transactions_business_id;
DROP INDEX uq_transaction_business_gcash_ref;
DROP INDEX idx_transactions_business_created;
DROP INDEX idx_transactions_business_customer;
DROP INDEX idx_transactions_business_status;
DROP INDEX idx_transactions_business_type;
ALTER TABLE transactions DROP COLUMN business_id;
ALTER TABLE transactions ADD CONSTRAINT transactions_customer_id_fkey
  FOREIGN KEY (customer_id) REFERENCES customers(id);
CREATE UNIQUE INDEX uq_transaction_gcash_ref_no
  ON transactions (gcash_ref_no) WHERE gcash_ref_no IS NOT NULL;
CREATE INDEX idx_transactions_created_at ON transactions (created_at DESC);
CREATE INDEX idx_transactions_customer ON transactions (customer_id);
CREATE INDEX idx_transactions_status ON transactions (status);
CREATE INDEX idx_transactions_type ON transactions (type);

-- Restore the two original singleton ledger tables.
ALTER TABLE opening_balances DROP CONSTRAINT fk_opening_balances_business;
ALTER TABLE opening_balances DROP CONSTRAINT opening_balances_pkey;
ALTER TABLE opening_balances DROP COLUMN business_id;
ALTER TABLE opening_balances ADD COLUMN id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE opening_balances ADD CONSTRAINT opening_balances_pkey PRIMARY KEY (id);
ALTER TABLE opening_balances ADD CONSTRAINT opening_balances_id_check CHECK (id = 1);

ALTER TABLE balance_ledger_lock DROP CONSTRAINT fk_balance_ledger_lock_business;
ALTER TABLE balance_ledger_lock DROP CONSTRAINT balance_ledger_lock_pkey;
ALTER TABLE balance_ledger_lock DROP COLUMN business_id;
ALTER TABLE balance_ledger_lock ADD COLUMN id SMALLINT NOT NULL DEFAULT 1;
ALTER TABLE balance_ledger_lock ADD CONSTRAINT balance_ledger_lock_pkey PRIMARY KEY (id);
ALTER TABLE balance_ledger_lock ADD CONSTRAINT balance_ledger_lock_id_check CHECK (id = 1);

-- Restore original indexes and remove tenant keys from balance history.
ALTER TABLE balance_fundings DROP CONSTRAINT fk_balance_fundings_business;
DROP INDEX idx_balance_fundings_business_created;
ALTER TABLE balance_fundings DROP COLUMN business_id;
CREATE INDEX idx_balance_fundings_created_at ON balance_fundings (created_at DESC, id DESC);

ALTER TABLE balance_adjustments DROP CONSTRAINT fk_balance_adjustments_business;
DROP INDEX idx_balance_adjustments_business_created;
ALTER TABLE balance_adjustments DROP COLUMN business_id;
CREATE INDEX idx_balance_adjustments_created_at ON balance_adjustments (created_at DESC, id DESC);

-- Restore globally unique transfer reversal references.
ALTER TABLE balance_transfers DROP CONSTRAINT fk_transfer_reversal_same_business;
ALTER TABLE balance_transfers DROP CONSTRAINT fk_balance_transfers_business;
ALTER TABLE balance_transfers DROP CONSTRAINT uq_balance_transfers_business_id;
DROP INDEX uq_transfer_business_reversal;
DROP INDEX idx_balance_transfers_business_created;
ALTER TABLE balance_transfers DROP COLUMN business_id;
ALTER TABLE balance_transfers ADD CONSTRAINT balance_transfers_reversal_of_id_key
  UNIQUE (reversal_of_id);
ALTER TABLE balance_transfers ADD CONSTRAINT balance_transfers_reversal_of_id_fkey
  FOREIGN KEY (reversal_of_id) REFERENCES balance_transfers(id);
CREATE INDEX idx_balance_transfers_created_at ON balance_transfers (created_at DESC);

ALTER TABLE balance_reconciliations DROP CONSTRAINT fk_balance_reconciliations_business;
DROP INDEX idx_balance_reconciliations_business_created;
ALTER TABLE balance_reconciliations DROP COLUMN business_id;
CREATE INDEX idx_balance_reconciliations_created_at ON balance_reconciliations (created_at DESC);

ALTER TABLE idempotency_records DROP CONSTRAINT fk_idempotency_business;
ALTER TABLE idempotency_records DROP CONSTRAINT uq_idempotency_business_admin_operation_key;
DROP INDEX idx_idempotency_business_created;
ALTER TABLE idempotency_records DROP COLUMN business_id;
ALTER TABLE idempotency_records ADD CONSTRAINT uq_idempotency_admin_operation_key
  UNIQUE (admin_id, operation, idempotency_key);

-- Drop only migration-added authentication/workspace structures.
DROP TABLE email_verification_challenges;
ALTER TABLE admins DROP CONSTRAINT chk_admin_has_auth_method;
DROP INDEX uq_admin_email_normalized;
DROP INDEX uq_admin_google_sub;
ALTER TABLE admins ALTER COLUMN password_hash SET NOT NULL;
ALTER TABLE admins DROP COLUMN full_name;
ALTER TABLE admins DROP COLUMN email;
ALTER TABLE admins DROP COLUMN email_verified_at;
ALTER TABLE admins DROP COLUMN google_sub;

DROP TABLE business_settings;
DROP TABLE business_memberships;
DROP TABLE businesses;

COMMIT;
