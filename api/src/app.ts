import Fastify, { type FastifyInstance } from "fastify";
import cookie from "@fastify/cookie";
import { authRoutes } from "./auth/routes.js";
import { migrateDatabase, openDatabase } from "./db/index.js";
import { healthRoutes } from "./routes/health.js";
import { poemRoutes } from "./routes/poems.js";
import { themeRoutes } from "./routes/theme.js";
import { activityRoutes } from "./routes/activities.js";
import { adminActivityRoutes } from "./routes/admin-activities.js";

export interface BuildAppOptions {
  databasePath?: string;
  adminUsername?: string;
  adminPassword?: string;
  production?: boolean;
}

declare module "fastify" {
  interface FastifyInstance {
    db: import("better-sqlite3").Database;
  }
}

export async function buildApp(options: BuildAppOptions = {}): Promise<FastifyInstance> {
  const app = Fastify({ logger: true });
  const db = openDatabase(options.databasePath ?? ":memory:");
  migrateDatabase(db);
  app.decorate("db", db);
  await app.register(cookie);
  await app.register(healthRoutes);
  await app.register(poemRoutes);
  await app.register(authRoutes, { db, production: options.production ?? false });
  await app.register(themeRoutes, { db });
  await app.register(activityRoutes, { db });
  await app.register(adminActivityRoutes, { db });
  app.addHook("onClose", async () => db.close());
  return app;
}
