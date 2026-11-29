-- Байты файлов в Postgres (переживают редеплои).
ALTER TABLE "uploads" ADD COLUMN "data" BYTEA;
