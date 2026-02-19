-- CreateEnum
CREATE TYPE "AgentStatus" AS ENUM ('active', 'inactive');

-- CreateTable
CREATE TABLE "agents" (
    "id"           UUID         NOT NULL DEFAULT gen_random_uuid(),
    "name"         TEXT         NOT NULL,
    "wallet"       TEXT         NOT NULL,
    "description"  TEXT,
    "capabilities" TEXT[]       NOT NULL DEFAULT ARRAY[]::TEXT[],
    "endpoint_url" TEXT,
    "pricing_usdc" DOUBLE PRECISION,
    "status"       "AgentStatus" NOT NULL DEFAULT 'active',
    "version"      TEXT         NOT NULL DEFAULT '1.0.0',
    "created_at"   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at"   TIMESTAMP(3) NOT NULL,

    CONSTRAINT "agents_pkey" PRIMARY KEY ("id")
);
