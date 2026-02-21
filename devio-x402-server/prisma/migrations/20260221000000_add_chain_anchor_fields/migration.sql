-- AlterTable
ALTER TABLE "tasks"
    ADD COLUMN "chain_anchor_tx"    TEXT,
    ADD COLUMN "chain_anchor_hash"  TEXT,
    ADD COLUMN "chain_anchor_block" INTEGER;
