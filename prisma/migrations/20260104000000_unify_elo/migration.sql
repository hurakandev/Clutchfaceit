-- Унификация ELO: единый рейтинг вместо раздельных elo5/elo1.
ALTER TABLE "users" ADD COLUMN "elo" INTEGER NOT NULL DEFAULT 800;
ALTER TABLE "users" ADD COLUMN "bestElo" INTEGER NOT NULL DEFAULT 800;
UPDATE "users" SET "elo" = "elo5", "bestElo" = "bestElo5";
ALTER TABLE "users" DROP COLUMN "elo5";
ALTER TABLE "users" DROP COLUMN "elo1";
ALTER TABLE "users" DROP COLUMN "bestElo5";
ALTER TABLE "users" DROP COLUMN "bestElo1";