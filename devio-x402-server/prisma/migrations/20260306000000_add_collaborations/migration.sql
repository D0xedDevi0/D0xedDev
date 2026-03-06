-- Migration: 20260306000000_add_collaborations
-- Adds the collaborations table and CollaborationStatus enum for the
-- OpenClaw collaboration protocol (migrated from JSON file storage).

CREATE TYPE "CollaborationStatus" AS ENUM ('pending', 'active', 'completed', 'rejected');

CREATE TABLE "collaborations" (
    "id"               TEXT NOT NULL,
    "from_agent"       TEXT NOT NULL,
    "to_agent"         TEXT NOT NULL,
    "task_type"        TEXT NOT NULL,
    "task_description" TEXT,
    "task_bounty_usdc" DOUBLE PRECISION NOT NULL DEFAULT 0.01,
    "task_payload"     JSONB,
    "agent_card"       JSONB,
    "status"           "CollaborationStatus" NOT NULL DEFAULT 'pending',
    "rejection_reason" TEXT,
    "created_at"       TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at"       TIMESTAMP(3) NOT NULL,

    CONSTRAINT "collaborations_pkey" PRIMARY KEY ("id")
);
