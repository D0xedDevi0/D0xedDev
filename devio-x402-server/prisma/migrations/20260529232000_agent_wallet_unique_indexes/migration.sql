-- Remove pre-existing duplicate wallet rows before enforcing uniqueness.
-- The canonical row for a wallet is the oldest created row; newer duplicates are removed
-- so historical deployments can migrate instead of failing on duplicate drift.
DELETE FROM "agents" newer
USING "agents" older
WHERE LOWER(newer."wallet") = LOWER(older."wallet")
  AND newer."created_at" > older."created_at";

-- Enforce one public agent registration per wallet.
CREATE UNIQUE INDEX "agents_wallet_key" ON "agents"("wallet");

-- Accelerate public registry filters and newest-first ordering.
CREATE INDEX "agents_status_created_at_idx" ON "agents"("status", "created_at" DESC);
CREATE INDEX "agents_created_at_idx" ON "agents"("created_at" DESC);
