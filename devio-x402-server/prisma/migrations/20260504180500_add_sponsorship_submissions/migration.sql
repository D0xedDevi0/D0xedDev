-- CreateTable
CREATE TABLE "sponsorship_submissions" (
    "id" TEXT NOT NULL,
    "project_name" TEXT NOT NULL,
    "token_address" TEXT,
    "chain" TEXT NOT NULL,
    "website" TEXT NOT NULL,
    "twitter" TEXT,
    "telegram_or_discord" TEXT,
    "team_contact" TEXT NOT NULL,
    "request_type" TEXT NOT NULL,
    "budget_or_allocation" TEXT NOT NULL,
    "lp_details" TEXT,
    "why_fit" TEXT NOT NULL,
    "disclaimer_accepted" BOOLEAN NOT NULL DEFAULT true,
    "screening_risk_level" TEXT NOT NULL,
    "screening_flags" JSONB,
    "screening_summary" TEXT NOT NULL,
    "screening_recommended_status" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'submitted',
    "submitted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sponsorship_submissions_pkey" PRIMARY KEY ("id")
);

-- Indexes
CREATE INDEX "sponsorship_submissions_status_idx" ON "sponsorship_submissions"("status");
CREATE INDEX "sponsorship_submissions_submitted_at_idx" ON "sponsorship_submissions"("submitted_at");
CREATE INDEX "sponsorship_submissions_screening_risk_level_idx" ON "sponsorship_submissions"("screening_risk_level");
