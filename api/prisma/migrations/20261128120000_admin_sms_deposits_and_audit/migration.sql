-- CreateEnum
CREATE TYPE "DepositRequestStatus" AS ENUM ('pending_match', 'confirmed', 'unmatched', 'flagged_duplicate', 'expired', 'manual_review');

-- CreateEnum
CREATE TYPE "MatchConfidence" AS ENUM ('exact_reference', 'amount_window', 'score_high', 'score_medium', 'score_low', 'manual');

-- AlterEnum
ALTER TYPE "AdminRole" ADD VALUE 'support';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "TransactionStatus" ADD VALUE 'pending_match';
ALTER TYPE "TransactionStatus" ADD VALUE 'unmatched';
ALTER TYPE "TransactionStatus" ADD VALUE 'flagged_duplicate';
ALTER TYPE "TransactionStatus" ADD VALUE 'expired';

-- AlterEnum
ALTER TYPE "UserStatus" ADD VALUE 'frozen';

-- AlterTable
ALTER TABLE "admin_users" ADD COLUMN     "pin_hash" TEXT,
ADD COLUMN     "telegram_id" BIGINT;

-- AlterTable
ALTER TABLE "wallet_transactions" ADD COLUMN     "admin_note" TEXT,
ADD COLUMN     "payment_method" TEXT,
ADD COLUMN     "payment_ref" TEXT,
ADD COLUMN     "proof_content" TEXT,
ADD COLUMN     "proof_file_url" TEXT,
ADD COLUMN     "proof_type" TEXT;

-- CreateTable
CREATE TABLE "admin_audit_log" (
    "id" TEXT NOT NULL,
    "admin_id" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "target_id" TEXT,
    "reason" TEXT,
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "admin_audit_log_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "raw_sms_log" (
    "id" TEXT NOT NULL,
    "sender" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "received_at" TIMESTAMP(3) NOT NULL,
    "device_id" TEXT,
    "parsed" BOOLEAN NOT NULL DEFAULT false,
    "parser_used" TEXT,
    "parsed_amount" DECIMAL(18,2),
    "parsed_txn_id" TEXT,
    "parsed_sender" TEXT,
    "parsed_timestamp" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "raw_sms_log_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "deposit_requests" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "payment_method" TEXT NOT NULL,
    "claimedAmount" DECIMAL(18,2) NOT NULL,
    "deposit_reference" TEXT NOT NULL,
    "status" "DepositRequestStatus" NOT NULL DEFAULT 'pending_match',
    "expires_at" TIMESTAMP(3) NOT NULL,
    "user_sms_text" TEXT,
    "user_parsed_amount" DECIMAL(18,2),
    "user_parsed_txn_id" TEXT,
    "user_parsed_recipient" TEXT,
    "user_parsed_time" TIMESTAMP(3),
    "proof_file_url" TEXT,
    "matched_sms_id" TEXT,
    "match_confidence" "MatchConfidence",
    "match_score" INTEGER,
    "bank_parsed_amount" DECIMAL(18,2),
    "bank_parsed_txn_id" TEXT,
    "bank_parsed_sender" TEXT,
    "bank_parsed_time" TIMESTAMP(3),
    "provider_txn_id" TEXT,
    "matched_at" TIMESTAMP(3),
    "manual_review_note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "deposit_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "consumed_provider_txn_ids" (
    "id" TEXT NOT NULL,
    "provider_txn_id" TEXT NOT NULL,
    "deposit_request_id" TEXT NOT NULL,
    "consumed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "consumed_provider_txn_ids_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "admin_audit_log_admin_id_idx" ON "admin_audit_log"("admin_id");

-- CreateIndex
CREATE INDEX "admin_audit_log_action_idx" ON "admin_audit_log"("action");

-- CreateIndex
CREATE INDEX "admin_audit_log_created_at_idx" ON "admin_audit_log"("created_at");

-- CreateIndex
CREATE INDEX "raw_sms_log_received_at_idx" ON "raw_sms_log"("received_at");

-- CreateIndex
CREATE INDEX "raw_sms_log_parsed_idx" ON "raw_sms_log"("parsed");

-- CreateIndex
CREATE UNIQUE INDEX "deposit_requests_deposit_reference_key" ON "deposit_requests"("deposit_reference");

-- CreateIndex
CREATE INDEX "deposit_requests_user_id_idx" ON "deposit_requests"("user_id");

-- CreateIndex
CREATE INDEX "deposit_requests_status_idx" ON "deposit_requests"("status");

-- CreateIndex
CREATE INDEX "deposit_requests_deposit_reference_idx" ON "deposit_requests"("deposit_reference");

-- CreateIndex
CREATE INDEX "deposit_requests_expires_at_idx" ON "deposit_requests"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "consumed_provider_txn_ids_provider_txn_id_key" ON "consumed_provider_txn_ids"("provider_txn_id");

-- CreateIndex
CREATE UNIQUE INDEX "admin_users_telegram_id_key" ON "admin_users"("telegram_id");

-- CreateIndex
CREATE INDEX "wallet_transactions_payment_ref_idx" ON "wallet_transactions"("payment_ref");

-- AddForeignKey
ALTER TABLE "admin_audit_log" ADD CONSTRAINT "admin_audit_log_admin_id_fkey" FOREIGN KEY ("admin_id") REFERENCES "admin_users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deposit_requests" ADD CONSTRAINT "deposit_requests_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deposit_requests" ADD CONSTRAINT "deposit_requests_matched_sms_id_fkey" FOREIGN KEY ("matched_sms_id") REFERENCES "raw_sms_log"("id") ON DELETE SET NULL ON UPDATE CASCADE;

