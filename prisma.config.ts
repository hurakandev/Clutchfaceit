import "dotenv/config";
import { definePrismaConfig } from "prisma/config";
import { defineConfig, prisma7Schema } from "@prisma/orm-postgres/config";

// Prisma 8: контракт строится из текущей schema.prisma (Prisma 7),
// эмитится в src/prisma/, строка подключения — из env (Compute сам подключит ветку).
export default definePrismaConfig({
  orm: defineConfig({
    contract: prisma7Schema("prisma/schema.prisma"),
    output: "src/prisma",
    db: {
      connection: process.env["DATABASE_URL"],
    },
  }),
});
