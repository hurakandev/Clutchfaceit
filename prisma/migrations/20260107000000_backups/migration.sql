-- Таблица бэкапов: gzip-снапшоты состояния.
CREATE TABLE "backups" (
    "id" TEXT NOT NULL,
    "createdAt" BIGINT NOT NULL,
    "size" INTEGER NOT NULL,
    "payload" BYTEA NOT NULL,
    CONSTRAINT "backups_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "backups_createdAt_idx" ON "backups"("createdAt");