-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "telegramId" TEXT,
    "nickname" TEXT NOT NULL,
    "username" TEXT,
    "cfProfileId" TEXT,
    "elo5" INTEGER NOT NULL DEFAULT 800,
    "elo1" INTEGER NOT NULL DEFAULT 800,
    "bestElo5" INTEGER NOT NULL DEFAULT 800,
    "bestElo1" INTEGER NOT NULL DEFAULT 800,
    "role" TEXT NOT NULL DEFAULT 'PLAYER',
    "createdAt" BIGINT NOT NULL,
    "lastSeenAt" BIGINT NOT NULL,
    "isBot" BOOLEAN NOT NULL DEFAULT false,
    "stats" JSONB NOT NULL,
    "cooldownUntil" BIGINT NOT NULL DEFAULT 0,
    "acceptMisses" JSONB NOT NULL,
    "karma" JSONB NOT NULL,
    "settings" JSONB,
    "items" JSONB,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" BIGINT NOT NULL,
    "expiresAt" BIGINT NOT NULL,

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "login_links" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "createdAt" BIGINT NOT NULL,
    "expiresAt" BIGINT NOT NULL,
    "userId" TEXT,

    CONSTRAINT "login_links_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "queue_entries" (
    "id" TEXT NOT NULL,
    "mode" TEXT NOT NULL,
    "userIds" JSONB NOT NULL,
    "joinedAt" BIGINT NOT NULL,
    "priority" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "queue_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "matches" (
    "id" TEXT NOT NULL,
    "mode" TEXT NOT NULL,
    "phase" TEXT NOT NULL,
    "createdAt" BIGINT NOT NULL,
    "phaseStartedAt" BIGINT NOT NULL,
    "phaseEndsAt" BIGINT,
    "players" JSONB NOT NULL,
    "maps" JSONB NOT NULL,
    "bans" JSONB NOT NULL,
    "pickedMap" TEXT,
    "hostUserId" TEXT NOT NULL,
    "hostAttempt" INTEGER NOT NULL DEFAULT 0,
    "roomCode" TEXT,
    "roomCodeHistory" JSONB NOT NULL,
    "submissions" JSONB NOT NULL,
    "outcome" JSONB,
    "chat" JSONB NOT NULL,
    "watchdogWarned" BOOLEAN NOT NULL DEFAULT false,
    "cancelReason" TEXT,
    "adminNote" TEXT,
    "parties" JSONB NOT NULL,
    "botPlan" JSONB,

    CONSTRAINT "matches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bot_messages" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "telegramId" TEXT,
    "kind" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "buttons" JSONB NOT NULL,
    "createdAt" BIGINT NOT NULL,
    "sentAt" BIGINT,
    "pressed" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "bot_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "friend_requests" (
    "id" TEXT NOT NULL,
    "fromUserId" TEXT NOT NULL,
    "toUserId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "createdAt" BIGINT NOT NULL,
    "decidedAt" BIGINT,

    CONSTRAINT "friend_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "friendships" (
    "id" TEXT NOT NULL,
    "aId" TEXT NOT NULL,
    "bId" TEXT NOT NULL,
    "createdAt" BIGINT NOT NULL,

    CONSTRAINT "friendships_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "direct_messages" (
    "id" TEXT NOT NULL,
    "fromUserId" TEXT NOT NULL,
    "toUserId" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "createdAt" BIGINT NOT NULL,
    "readAt" BIGINT,

    CONSTRAINT "direct_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "karma_ratings" (
    "id" TEXT NOT NULL,
    "matchId" TEXT NOT NULL,
    "raterId" TEXT NOT NULL,
    "targetId" TEXT NOT NULL,
    "value" INTEGER NOT NULL,
    "createdAt" BIGINT NOT NULL,

    CONSTRAINT "karma_ratings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "uploads" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "matchId" TEXT,
    "kind" TEXT NOT NULL,
    "filename" TEXT NOT NULL,
    "storedName" TEXT NOT NULL,
    "mime" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "phash" TEXT NOT NULL,
    "createdAt" BIGINT NOT NULL,
    "deletedAt" BIGINT,

    CONSTRAINT "uploads_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tournaments" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "mode" TEXT NOT NULL,
    "format" TEXT NOT NULL DEFAULT 'ROUND_ROBIN',
    "capacity" INTEGER NOT NULL,
    "prizeAmount" INTEGER NOT NULL DEFAULT 0,
    "prizeType" TEXT NOT NULL DEFAULT 'NONE',
    "prizeText" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "startsAt" BIGINT NOT NULL,
    "createdBy" TEXT NOT NULL,
    "createdAt" BIGINT NOT NULL,
    "finishedAt" BIGINT,

    CONSTRAINT "tournaments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tournament_entries" (
    "id" TEXT NOT NULL,
    "tournamentId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "nickname" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'CONFIRMED',
    "registeredAt" BIGINT NOT NULL,
    "place" INTEGER,

    CONSTRAINT "tournament_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tournament_matches" (
    "id" TEXT NOT NULL,
    "tournamentId" TEXT NOT NULL,
    "round" INTEGER NOT NULL,
    "position" INTEGER NOT NULL,
    "aUserId" TEXT,
    "bUserId" TEXT,
    "scoreA" INTEGER,
    "scoreB" INTEGER,
    "status" TEXT NOT NULL DEFAULT 'SCHEDULED',
    "reportedBy" TEXT,
    "reportedAt" BIGINT,

    CONSTRAINT "tournament_matches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sanctions" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "level" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "issuedBy" TEXT NOT NULL,
    "startsAt" BIGINT NOT NULL,
    "expiresAt" BIGINT,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "liftedBy" TEXT,

    CONSTRAINT "sanctions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_log" (
    "id" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "targetType" TEXT NOT NULL,
    "targetId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "meta" JSONB NOT NULL,
    "createdAt" BIGINT NOT NULL,

    CONSTRAINT "audit_log_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_telegramId_key" ON "users"("telegramId");

-- CreateIndex
CREATE UNIQUE INDEX "users_nickname_key" ON "users"("nickname");

-- CreateIndex
CREATE UNIQUE INDEX "users_cfProfileId_key" ON "users"("cfProfileId");

-- CreateIndex
CREATE INDEX "users_role_idx" ON "users"("role");

-- CreateIndex
CREATE INDEX "users_lastSeenAt_idx" ON "users"("lastSeenAt");

-- CreateIndex
CREATE UNIQUE INDEX "sessions_tokenHash_key" ON "sessions"("tokenHash");

-- CreateIndex
CREATE INDEX "sessions_userId_idx" ON "sessions"("userId");

-- CreateIndex
CREATE INDEX "sessions_expiresAt_idx" ON "sessions"("expiresAt");

-- CreateIndex
CREATE INDEX "login_links_expiresAt_idx" ON "login_links"("expiresAt");

-- CreateIndex
CREATE INDEX "queue_entries_mode_idx" ON "queue_entries"("mode");

-- CreateIndex
CREATE INDEX "matches_phase_idx" ON "matches"("phase");

-- CreateIndex
CREATE INDEX "matches_phaseStartedAt_idx" ON "matches"("phaseStartedAt");

-- CreateIndex
CREATE INDEX "bot_messages_userId_createdAt_idx" ON "bot_messages"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "bot_messages_telegramId_sentAt_idx" ON "bot_messages"("telegramId", "sentAt");

-- CreateIndex
CREATE INDEX "friend_requests_toUserId_status_idx" ON "friend_requests"("toUserId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "friend_requests_fromUserId_toUserId_key" ON "friend_requests"("fromUserId", "toUserId");

-- CreateIndex
CREATE INDEX "friendships_bId_idx" ON "friendships"("bId");

-- CreateIndex
CREATE UNIQUE INDEX "friendships_aId_bId_key" ON "friendships"("aId", "bId");

-- CreateIndex
CREATE INDEX "direct_messages_fromUserId_toUserId_createdAt_idx" ON "direct_messages"("fromUserId", "toUserId", "createdAt");

-- CreateIndex
CREATE INDEX "direct_messages_toUserId_readAt_idx" ON "direct_messages"("toUserId", "readAt");

-- CreateIndex
CREATE INDEX "karma_ratings_targetId_createdAt_idx" ON "karma_ratings"("targetId", "createdAt");

-- CreateIndex
CREATE INDEX "karma_ratings_raterId_targetId_createdAt_idx" ON "karma_ratings"("raterId", "targetId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "karma_ratings_matchId_raterId_targetId_key" ON "karma_ratings"("matchId", "raterId", "targetId");

-- CreateIndex
CREATE UNIQUE INDEX "uploads_storedName_key" ON "uploads"("storedName");

-- CreateIndex
CREATE INDEX "uploads_sha256_idx" ON "uploads"("sha256");

-- CreateIndex
CREATE INDEX "uploads_phash_idx" ON "uploads"("phash");

-- CreateIndex
CREATE INDEX "uploads_matchId_idx" ON "uploads"("matchId");

-- CreateIndex
CREATE INDEX "uploads_deletedAt_idx" ON "uploads"("deletedAt");

-- CreateIndex
CREATE INDEX "tournaments_status_startsAt_idx" ON "tournaments"("status", "startsAt");

-- CreateIndex
CREATE INDEX "tournament_entries_tournamentId_registeredAt_idx" ON "tournament_entries"("tournamentId", "registeredAt");

-- CreateIndex
CREATE UNIQUE INDEX "tournament_entries_tournamentId_userId_key" ON "tournament_entries"("tournamentId", "userId");

-- CreateIndex
CREATE INDEX "tournament_matches_tournamentId_status_idx" ON "tournament_matches"("tournamentId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "tournament_matches_tournamentId_round_position_key" ON "tournament_matches"("tournamentId", "round", "position");

-- CreateIndex
CREATE INDEX "sanctions_userId_status_idx" ON "sanctions"("userId", "status");

-- CreateIndex
CREATE INDEX "audit_log_createdAt_idx" ON "audit_log"("createdAt");

-- CreateIndex
CREATE INDEX "audit_log_targetType_targetId_idx" ON "audit_log"("targetType", "targetId");
