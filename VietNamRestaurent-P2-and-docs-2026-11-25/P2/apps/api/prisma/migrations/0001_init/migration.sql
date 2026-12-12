-- 0001_init: Vietnamese Pixel Restaurant P2 (hand-written to match prisma/schema.prisma).
-- NOTE: run `npx prisma migrate diff --from-empty --to-schema prisma/schema.prisma --script` in a
-- network-enabled environment to confirm there is no drift (tests also check column parity).

CREATE TYPE "AccountKind" AS ENUM ('GUEST', 'REGISTERED');
CREATE TYPE "AccountStatus" AS ENUM ('ACTIVE', 'BANNED');
CREATE TYPE "AdminRole" AS ENUM ('SUPER_ADMIN', 'ECONOMY_ADMIN', 'SUPPORT', 'AUDITOR');
CREATE TYPE "AdminStatus" AS ENUM ('ACTIVE', 'DISABLED');
CREATE TYPE "ConfigStatus" AS ENUM ('DRAFT', 'IN_REVIEW', 'PUBLISHED', 'ARCHIVED', 'REJECTED');
CREATE TYPE "AdjustmentStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

CREATE TABLE "accounts" (
  "id" TEXT NOT NULL,
  "kind" "AccountKind" NOT NULL DEFAULT 'GUEST',
  "status" "AccountStatus" NOT NULL DEFAULT 'ACTIVE',
  "email" TEXT,
  "passwordHash" TEXT,
  "banReason" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lastSeenAt" TIMESTAMP(3),
  CONSTRAINT "accounts_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "accounts_email_key" ON "accounts"("email");

CREATE TABLE "player_profiles" (
  "id" TEXT NOT NULL,
  "accountId" TEXT NOT NULL,
  "displayName" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "player_profiles_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "player_profiles_accountId_key" ON "player_profiles"("accountId");

CREATE TABLE "restaurants" (
  "id" TEXT NOT NULL,
  "ownerPlayerId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "level" INTEGER NOT NULL DEFAULT 1,
  "size" INTEGER NOT NULL DEFAULT 10,
  "doors" INTEGER NOT NULL DEFAULT 1,
  "version" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "restaurants_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "restaurants_ownerPlayerId_key" ON "restaurants"("ownerPlayerId");

CREATE TABLE "restaurant_progress" (
  "restaurantId" TEXT NOT NULL,
  "state" TEXT NOT NULL DEFAULT 'RUNNING',
  "xpPoints" INTEGER NOT NULL DEFAULT 0,
  "rating" DOUBLE PRECISION NOT NULL DEFAULT 3.0,
  "lastSimulatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "configVersionId" TEXT,
  CONSTRAINT "restaurant_progress_pkey" PRIMARY KEY ("restaurantId")
);

CREATE TABLE "upgrade_states" (
  "restaurantId" TEXT NOT NULL,
  "upgradeId" TEXT NOT NULL,
  "level" INTEGER NOT NULL DEFAULT 1,
  CONSTRAINT "upgrade_states_pkey" PRIMARY KEY ("restaurantId", "upgradeId")
);

CREATE TABLE "currency_balances" (
  "playerId" TEXT NOT NULL,
  "currency" TEXT NOT NULL,
  "balance" BIGINT NOT NULL DEFAULT 0,
  "version" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "currency_balances_pkey" PRIMARY KEY ("playerId", "currency"),
  CONSTRAINT "currency_balances_non_negative" CHECK ("balance" >= 0)
);

CREATE TABLE "wallet_ledger" (
  "id" TEXT NOT NULL,
  "playerId" TEXT NOT NULL,
  "currency" TEXT NOT NULL,
  "delta" BIGINT NOT NULL,
  "balanceAfter" BIGINT NOT NULL,
  "reason" TEXT NOT NULL,
  "sourceRef" TEXT,
  "actorAdminId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "wallet_ledger_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "wallet_ledger_delta_nonzero" CHECK ("delta" <> 0)
);
CREATE UNIQUE INDEX "wallet_ledger_reason_sourceRef_key" ON "wallet_ledger"("reason", "sourceRef");
CREATE INDEX "wallet_ledger_playerId_createdAt_idx" ON "wallet_ledger"("playerId", "createdAt");

CREATE TABLE "furniture_instances" (
  "id" TEXT NOT NULL,
  "restaurantId" TEXT NOT NULL,
  "modelId" TEXT NOT NULL,
  "pricePaid" INTEGER NOT NULL,
  "state" TEXT NOT NULL DEFAULT 'STORED',
  "x" INTEGER,
  "y" INTEGER,
  "rotation" INTEGER,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "soldAt" TIMESTAMP(3),
  CONSTRAINT "furniture_instances_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "furniture_instances_state_check" CHECK ("state" IN ('STORED', 'PLACED', 'SOLD'))
);
CREATE INDEX "furniture_instances_restaurantId_state_idx" ON "furniture_instances"("restaurantId", "state");

CREATE TABLE "idempotency_records" (
  "id" TEXT NOT NULL,
  "playerId" TEXT NOT NULL,
  "requestKey" TEXT NOT NULL,
  "endpoint" TEXT NOT NULL,
  "responseJson" JSONB NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "idempotency_records_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "idempotency_records_playerId_requestKey_key" ON "idempotency_records"("playerId", "requestKey");

CREATE TABLE "refresh_tokens" (
  "id" TEXT NOT NULL,
  "accountId" TEXT NOT NULL,
  "familyId" TEXT NOT NULL,
  "secretHash" TEXT NOT NULL,
  "parentId" TEXT,
  "rotatedAt" TIMESTAMP(3),
  "revokedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lastUsedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "refresh_tokens_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "refresh_tokens_accountId_idx" ON "refresh_tokens"("accountId");
CREATE INDEX "refresh_tokens_familyId_idx" ON "refresh_tokens"("familyId");

CREATE TABLE "admin_users" (
  "id" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "displayName" TEXT NOT NULL,
  "passwordHash" TEXT NOT NULL,
  "role" "AdminRole" NOT NULL,
  "status" "AdminStatus" NOT NULL DEFAULT 'ACTIVE',
  "tokenVersion" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lastLoginAt" TIMESTAMP(3),
  CONSTRAINT "admin_users_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "admin_users_email_key" ON "admin_users"("email");

CREATE TABLE "audit_events" (
  "id" TEXT NOT NULL,
  "actorType" TEXT NOT NULL,
  "actorId" TEXT,
  "actorEmail" TEXT,
  "action" TEXT NOT NULL,
  "targetType" TEXT,
  "targetId" TEXT,
  "metadata" JSONB,
  "requestId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "audit_events_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "audit_events_createdAt_idx" ON "audit_events"("createdAt");
CREATE INDEX "audit_events_actorId_idx" ON "audit_events"("actorId");
CREATE INDEX "audit_events_action_idx" ON "audit_events"("action");

-- Audit log is append-only (SRS section 10: immutable log for admin actions).
CREATE FUNCTION "audit_events_immutable"() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'audit_events is append-only';
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "audit_events_no_update" BEFORE UPDATE OR DELETE ON "audit_events"
  FOR EACH ROW EXECUTE FUNCTION "audit_events_immutable"();

CREATE TABLE "balance_config_versions" (
  "id" TEXT NOT NULL,
  "version" INTEGER NOT NULL,
  "label" TEXT NOT NULL,
  "status" "ConfigStatus" NOT NULL DEFAULT 'DRAFT',
  "payload" JSONB NOT NULL,
  "notes" TEXT,
  "baseVersionId" TEXT,
  "createdByAdminId" TEXT NOT NULL,
  "submittedAt" TIMESTAMP(3),
  "reviewedByAdminId" TEXT,
  "reviewedAt" TIMESTAMP(3),
  "reviewNote" TEXT,
  "publishedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "balance_config_versions_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "balance_config_versions_version_key" ON "balance_config_versions"("version");
CREATE INDEX "balance_config_versions_status_idx" ON "balance_config_versions"("status");
-- At most one PUBLISHED balance config at any time.
CREATE UNIQUE INDEX "balance_config_single_published" ON "balance_config_versions"("status") WHERE "status" = 'PUBLISHED';

CREATE TABLE "adjustment_requests" (
  "id" TEXT NOT NULL,
  "playerId" TEXT NOT NULL,
  "currency" TEXT NOT NULL,
  "delta" BIGINT NOT NULL,
  "reason" TEXT NOT NULL,
  "status" "AdjustmentStatus" NOT NULL DEFAULT 'PENDING',
  "requestedByAdminId" TEXT NOT NULL,
  "decidedByAdminId" TEXT,
  "decidedAt" TIMESTAMP(3),
  "decisionNote" TEXT,
  "ledgerId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "adjustment_requests_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "adjustment_requests_status_idx" ON "adjustment_requests"("status");
CREATE INDEX "adjustment_requests_playerId_idx" ON "adjustment_requests"("playerId");

CREATE TABLE "feature_flags" (
  "key" TEXT NOT NULL,
  "enabled" BOOLEAN NOT NULL DEFAULT false,
  "description" TEXT,
  "updatedByAdminId" TEXT,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "feature_flags_pkey" PRIMARY KEY ("key")
);

ALTER TABLE "player_profiles" ADD CONSTRAINT "player_profiles_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "restaurants" ADD CONSTRAINT "restaurants_ownerPlayerId_fkey" FOREIGN KEY ("ownerPlayerId") REFERENCES "player_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "restaurant_progress" ADD CONSTRAINT "restaurant_progress_restaurantId_fkey" FOREIGN KEY ("restaurantId") REFERENCES "restaurants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "upgrade_states" ADD CONSTRAINT "upgrade_states_restaurantId_fkey" FOREIGN KEY ("restaurantId") REFERENCES "restaurants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "currency_balances" ADD CONSTRAINT "currency_balances_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "player_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "wallet_ledger" ADD CONSTRAINT "wallet_ledger_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "player_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "furniture_instances" ADD CONSTRAINT "furniture_instances_restaurantId_fkey" FOREIGN KEY ("restaurantId") REFERENCES "restaurants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
