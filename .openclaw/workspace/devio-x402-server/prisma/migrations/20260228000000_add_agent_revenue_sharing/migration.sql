-- Phase 9.5: Agent Revenue Sharing
-- Adds earnings tracking to agents and creates payment/payout-queue tables.

-- Add earnings fields to agents table
ALTER TABLE "agents"
  ADD COLUMN "total_earnings"    DECIMAL(18, 6) NOT NULL DEFAULT 0,
  ADD COLUMN "lifetime_payments" INTEGER        NOT NULL DEFAULT 0;

-- Audit trail for every agent commission payout
CREATE TABLE "agent_payments" (
    "id"                UUID           NOT NULL DEFAULT gen_random_uuid(),
    "agent_id"          UUID           NOT NULL,
    "payment_amount"    DECIMAL(18, 6) NOT NULL,
    "commission_amount" DECIMAL(18, 6) NOT NULL,
    "token"             TEXT           NOT NULL,
    "payment_hash"      TEXT           NOT NULL,
    "payout_hash"       TEXT,
    "endpoint"          TEXT           NOT NULL,
    "payer"             TEXT           NOT NULL,
    "status"            TEXT           NOT NULL DEFAULT 'pending',
    "created_at"        TIMESTAMP(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "paid_at"           TIMESTAMP(3),

    CONSTRAINT "agent_payments_pkey" PRIMARY KEY ("id")
);

-- Queue for batched (gas-optimised) payouts
CREATE TABLE "agent_payout_queue" (
    "id"           UUID         NOT NULL DEFAULT gen_random_uuid(),
    "agent_id"     UUID         NOT NULL,
    "amount"       DECIMAL(18, 6) NOT NULL,
    "token"        TEXT         NOT NULL,
    "payment_id"   UUID         NOT NULL,
    "processed"    BOOLEAN      NOT NULL DEFAULT false,
    "created_at"   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processed_at" TIMESTAMP(3),

    CONSTRAINT "agent_payout_queue_pkey" PRIMARY KEY ("id")
);

-- Foreign keys
ALTER TABLE "agent_payments"
  ADD CONSTRAINT "agent_payments_agent_id_fkey"
  FOREIGN KEY ("agent_id") REFERENCES "agents"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "agent_payout_queue"
  ADD CONSTRAINT "agent_payout_queue_agent_id_fkey"
  FOREIGN KEY ("agent_id") REFERENCES "agents"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "agent_payout_queue"
  ADD CONSTRAINT "agent_payout_queue_payment_id_fkey"
  FOREIGN KEY ("payment_id") REFERENCES "agent_payments"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
