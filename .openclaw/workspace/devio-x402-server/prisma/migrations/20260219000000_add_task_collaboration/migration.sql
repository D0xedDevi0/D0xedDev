-- CreateEnum
CREATE TYPE "TaskStatus" AS ENUM ('pending', 'assigned', 'in_progress', 'completed', 'failed');

-- CreateTable
CREATE TABLE "tasks" (
    "id"                  UUID         NOT NULL DEFAULT gen_random_uuid(),
    "title"               TEXT         NOT NULL,
    "description"         TEXT,
    "capability_required" TEXT         NOT NULL,
    "status"              "TaskStatus" NOT NULL DEFAULT 'pending',
    "requester_wallet"    TEXT         NOT NULL,
    "assigned_agent_id"   UUID,
    "assigned_at"         TIMESTAMP(3),
    "completed_at"        TIMESTAMP(3),
    "result"              JSONB,
    "error"               TEXT,
    "handoff_chain"       JSONB[]      NOT NULL DEFAULT ARRAY[]::JSONB[],
    "created_at"          TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at"          TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tasks_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_assigned_agent_id_fkey"
    FOREIGN KEY ("assigned_agent_id") REFERENCES "agents"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;
