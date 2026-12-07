
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../generated/prisma/index.js";

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
};

function getConnectionString(): string {
  const configuredUrl = process.env.DATABASE_URL;

  if (!configuredUrl) {
    if (process.env.NODE_ENV === "production") {
      throw new Error(
        "DATABASE_URL must be configured in production."
      );
    }

    return "postgresql://paty:paty_dev@localhost:5432/paty_flores?schema=public";
  }

  if (!configuredUrl.startsWith("prisma+postgres://")) {
    return configuredUrl;
  }

  const apiKey = configuredUrl.match(/[?&]api_key=([^&]+)/)?.[1];

  if (!apiKey) {
    throw new Error("Invalid Prisma Postgres connection URL.");
  }

  try {
    const connectionInfo = JSON.parse(
      Buffer.from(apiKey, "base64url").toString("utf8")
    ) as {
      databaseUrl?: string;
    };

    if (!connectionInfo.databaseUrl) {
      throw new Error("Database URL not found in Prisma connection information.");
    }

    return connectionInfo.databaseUrl;
  } catch {
    throw new Error("Could not decode Prisma Postgres connection information.");
  }
}

const connectionString = getConnectionString();
const adapter = new PrismaPg({ connectionString });
const prismaClient = new PrismaClient({ adapter });

export const prisma = globalForPrisma.prisma ?? prismaClient;

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
