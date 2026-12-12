-- Multi-tenant workspace migration. Apply only to an isolated staging clone first.
-- This script deliberately aborts unless the legacy installation has one admin.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '0';

DO $$
BEGIN
  IF (SELECT count(*) FROM admins) <> 1 THEN
    RAISE EXCEPTION 'Expected exactly one legacy admin. Stop and provide an explicit tenant mapping.';
  END IF;
END $$;

CREATE TABLE businesses (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name VARCHAR(120) NOT NULL CHECK (length(btrim(name)) > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE business_memberships (
  business_id BIGINT NOT NULL REFERENCES businesses(id) ON DELETE RESTRICT,
  admin_id BIGINT NOT NULL REFERENCES admins(id) ON DELETE RESTRICT,
  role VARCHAR(16) NOT NULL CHECK (role IN ('OWNER', 'MEMBER')),
  status VARCHAR(16) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'SUSPENDED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (business_id, admin_id)
);
CREATE UNIQUE INDEX uq_business_one_owner ON business_memberships(business_id) WHERE role = 'OWNER';
CREATE INDEX idx_membership_admin_status ON business_memberships(admin_id, status);

CREATE TABLE business_settings (
  business_id BIGINT PRIMARY KEY REFERENCES businesses(id) ON DELETE RESTRICT,
  timezone VARCHAR(64) NOT NULL DEFAULT 'Asia/Manila',
  currency CHAR(3) NOT NULL DEFAULT 'PHP',
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE admins ADD COLUMN full_name VARCHAR(120);
ALTER TABLE admins ADD COLUMN email VARCHAR(320);
ALTER TABLE admins ADD COLUMN email_verified_at TIMESTAMPTZ;
ALTER TABLE admins ADD COLUMN google_sub VARCHAR(255);
ALTER TABLE admins ALTER COLUMN password_hash DROP NOT NULL;
ALTER TABLE admins ADD CONSTRAINT chk_admin_has_auth_method
  CHECK (password_hash IS NOT NULL OR google_sub IS NOT NULL);
CREATE UNIQUE INDEX uq_admin_email_normalized ON admins(lower(btrim(email))) WHERE email IS NOT NULL;
CREATE UNIQUE INDEX uq_admin_google_sub ON admins(google_sub) WHERE google_sub IS NOT NULL;

INSERT INTO businesses(name) VALUES ('GCash Ledger Business');
INSERT INTO business_memberships(business_id, admin_id, role)
  SELECT b.id, a.id, 'OWNER' FROM businesses b CROSS JOIN admins a;
INSERT INTO business_settings(business_id) SELECT id FROM businesses;

ALTER TABLE customers ADD COLUMN business_id BIGINT;
UPDATE customers SET business_id = (SELECT id FROM businesses ORDER BY id LIMIT 1);
ALTER TABLE customers ALTER COLUMN business_id SET NOT NULL;
ALTER TABLE customers ADD CONSTRAINT fk_customers_business FOREIGN KEY (business_id) REFERENCES businesses(id);
ALTER TABLE customers ADD CONSTRAINT uq_customers_business_id UNIQUE (business_id, id);
DROP INDEX uq_customers_normalized_phone_number;
CREATE UNIQUE INDEX uq_customers_business_normalized_phone
  ON customers (business_id, regexp_replace(btrim(phone_number), '[[:space:]().-]', '', 'g'));
CREATE INDEX idx_customers_business_name ON customers (business_id, name);

ALTER TABLE transactions ADD COLUMN business_id BIGINT;
UPDATE transactions SET business_id = (SELECT id FROM businesses ORDER BY id LIMIT 1);
ALTER TABLE transactions ALTER COLUMN business_id SET NOT NULL;
ALTER TABLE transactions ADD CONSTRAINT fk_transactions_business FOREIGN KEY (business_id) REFERENCES businesses(id);
ALTER TABLE transactions ADD CONSTRAINT uq_transactions_business_id UNIQUE (business_id, id);
ALTER TABLE transactions DROP CONSTRAINT transactions_customer_id_fkey;
ALTER TABLE transactions ADD CONSTRAINT fk_transactions_business_customer
  FOREIGN KEY (business_id, customer_id) REFERENCES customers(business_id, id);
DROP INDEX uq_transaction_gcash_ref_no;
CREATE UNIQUE INDEX uq_transaction_business_gcash_ref
  ON transactions (business_id, gcash_ref_no) WHERE gcash_ref_no IS NOT NULL;
DROP INDEX idx_transactions_created_at;
DROP INDEX idx_transactions_customer;
DROP INDEX idx_transactions_status;
DROP INDEX idx_transactions_type;
CREATE INDEX idx_transactions_business_created ON transactions (business_id, created_at DESC, id DESC);
CREATE INDEX idx_transactions_business_customer ON transactions (business_id, customer_id);
CREATE INDEX idx_transactions_business_status ON transactions (business_id, status, created_at DESC);
CREATE INDEX idx_transactions_business_type ON transactions (business_id, type, created_at DESC);

ALTER TABLE opening_balances ADD COLUMN business_id BIGINT;
UPDATE opening_balances SET business_id = (SELECT id FROM businesses ORDER BY id LIMIT 1);
ALTER TABLE opening_balances ALTER COLUMN business_id SET NOT NULL;
ALTER TABLE opening_balances DROP CONSTRAINT opening_balances_pkey;
ALTER TABLE opening_balances DROP CONSTRAINT opening_balances_id_check;
ALTER TABLE opening_balances DROP COLUMN id;
ALTER TABLE opening_balances ADD PRIMARY KEY (business_id);
ALTER TABLE opening_balances ADD CONSTRAINT fk_opening_balances_business FOREIGN KEY (business_id) REFERENCES businesses(id);

ALTER TABLE balance_ledger_lock ADD COLUMN business_id BIGINT;
UPDATE balance_ledger_lock SET business_id = (SELECT id FROM businesses ORDER BY id LIMIT 1);
ALTER TABLE balance_ledger_lock ALTER COLUMN business_id SET NOT NULL;
ALTER TABLE balance_ledger_lock DROP CONSTRAINT balance_ledger_lock_pkey;
ALTER TABLE balance_ledger_lock DROP CONSTRAINT balance_ledger_lock_id_check;
ALTER TABLE balance_ledger_lock DROP COLUMN id;
ALTER TABLE balance_ledger_lock ADD PRIMARY KEY (business_id);
ALTER TABLE balance_ledger_lock ADD CONSTRAINT fk_balance_ledger_lock_business FOREIGN KEY (business_id) REFERENCES businesses(id);
INSERT INTO balance_ledger_lock (business_id)
  SELECT id FROM businesses WHERE NOT EXISTS (
    SELECT 1 FROM balance_ledger_lock WHERE balance_ledger_lock.business_id=businesses.id
  );
INSERT INTO opening_balances (business_id,cash_centavos,gcash_centavos,initialized_by)
  SELECT b.id,0,0,a.id FROM businesses b CROSS JOIN admins a
  WHERE NOT EXISTS (SELECT 1 FROM opening_balances o WHERE o.business_id=b.id);

ALTER TABLE balance_fundings ADD COLUMN business_id BIGINT;
UPDATE balance_fundings SET business_id = (SELECT id FROM businesses ORDER BY id LIMIT 1);
ALTER TABLE balance_fundings ALTER COLUMN business_id SET NOT NULL;
ALTER TABLE balance_fundings ADD CONSTRAINT fk_balance_fundings_business FOREIGN KEY (business_id) REFERENCES businesses(id);
DROP INDEX idx_balance_fundings_created_at;
CREATE INDEX idx_balance_fundings_business_created ON balance_fundings(business_id, created_at DESC, id DESC);

ALTER TABLE balance_adjustments ADD COLUMN business_id BIGINT;
UPDATE balance_adjustments SET business_id = (SELECT id FROM businesses ORDER BY id LIMIT 1);
ALTER TABLE balance_adjustments ALTER COLUMN business_id SET NOT NULL;
ALTER TABLE balance_adjustments ADD CONSTRAINT fk_balance_adjustments_business FOREIGN KEY (business_id) REFERENCES businesses(id);
DROP INDEX idx_balance_adjustments_created_at;
CREATE INDEX idx_balance_adjustments_business_created ON balance_adjustments(business_id, created_at DESC, id DESC);

ALTER TABLE balance_transfers ADD COLUMN business_id BIGINT;
UPDATE balance_transfers SET business_id = (SELECT id FROM businesses ORDER BY id LIMIT 1);
ALTER TABLE balance_transfers ALTER COLUMN business_id SET NOT NULL;
ALTER TABLE balance_transfers ADD CONSTRAINT fk_balance_transfers_business FOREIGN KEY (business_id) REFERENCES businesses(id);
ALTER TABLE balance_transfers ADD CONSTRAINT uq_balance_transfers_business_id UNIQUE (business_id, id);
ALTER TABLE balance_transfers DROP CONSTRAINT balance_transfers_reversal_of_id_fkey;
ALTER TABLE balance_transfers DROP CONSTRAINT balance_transfers_reversal_of_id_key;
ALTER TABLE balance_transfers ADD CONSTRAINT fk_transfer_reversal_same_business
  FOREIGN KEY (business_id, reversal_of_id) REFERENCES balance_transfers(business_id, id);
CREATE UNIQUE INDEX uq_transfer_business_reversal
  ON balance_transfers(business_id, reversal_of_id) WHERE reversal_of_id IS NOT NULL;
DROP INDEX idx_balance_transfers_created_at;
CREATE INDEX idx_balance_transfers_business_created ON balance_transfers(business_id, created_at DESC, id DESC);

ALTER TABLE balance_reconciliations ADD COLUMN business_id BIGINT;
UPDATE balance_reconciliations SET business_id = (SELECT id FROM businesses ORDER BY id LIMIT 1);
ALTER TABLE balance_reconciliations ALTER COLUMN business_id SET NOT NULL;
ALTER TABLE balance_reconciliations ADD CONSTRAINT fk_balance_reconciliations_business FOREIGN KEY (business_id) REFERENCES businesses(id);
DROP INDEX idx_balance_reconciliations_created_at;
CREATE INDEX idx_balance_reconciliations_business_created ON balance_reconciliations(business_id, created_at DESC, id DESC);

ALTER TABLE idempotency_records ADD COLUMN business_id BIGINT;
UPDATE idempotency_records SET business_id = (SELECT id FROM businesses ORDER BY id LIMIT 1);
ALTER TABLE idempotency_records ALTER COLUMN business_id SET NOT NULL;
ALTER TABLE idempotency_records ADD CONSTRAINT fk_idempotency_business FOREIGN KEY (business_id) REFERENCES businesses(id);
ALTER TABLE idempotency_records DROP CONSTRAINT uq_idempotency_admin_operation_key;
ALTER TABLE idempotency_records ADD CONSTRAINT uq_idempotency_business_admin_operation_key
  UNIQUE (business_id, admin_id, operation, idempotency_key);
CREATE INDEX idx_idempotency_business_created ON idempotency_records(business_id, created_at);

CREATE TABLE email_verification_challenges (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  admin_id BIGINT NOT NULL REFERENCES admins(id) ON DELETE CASCADE,
  purpose VARCHAR(24) NOT NULL CHECK (purpose IN ('REGISTRATION', 'EMAIL_CHANGE')),
  token_digest BYTEA NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  attempts SMALLINT NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 5),
  consumed_at TIMESTAMPTZ,
  last_sent_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_email_challenges_admin_purpose ON email_verification_challenges(admin_id, purpose, created_at DESC);

COMMIT;
