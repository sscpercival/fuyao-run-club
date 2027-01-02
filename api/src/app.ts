import Fastify, { type FastifyInstance } from "fastify";
import { resolve } from "node:path";
import cookie from "@fastify/cookie";
import { authRoutes } from "./auth/routes.js";
import { migrateDatabase, openDatabase } from "./db/index.js";
import { healthRoutes } from "./routes/health.js";
import { poemRoutes } from "./routes/poems.js";
import { themeRoutes } from "./routes/theme.js";
import { activityRoutes } from "./routes/activities.js";
import { adminActivityRoutes } from "./routes/admin-activities.js";
import { uploadRoutes } from "./routes/uploads.js";
import { checkinRoutes } from "./routes/checkins.js";
import { runRoutes } from "./routes/runs.js";
import { leaderboardRoutes } from "./routes/leaderboard.js";
import { memberRoutes } from "./routes/members.js";
import { postRoutes } from "./routes/posts.js";
import { adminRecordRoutes } from "./routes/admin-records.js";
import { adminModerationRoutes } from "./routes/admin-moderation.js";

export interface BuildAppOptions {
  databasePath?: string;
  adminUsername?: string;
  adminPassword?: string;
  production?: boolean;
  uploadDir?: string;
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
  await app.register(uploadRoutes, { uploadDir: resolve(options.uploadDir ?? resolve(process.cwd(), "uploads")) });
  await app.register(checkinRoutes, { db });
  await app.register(runRoutes, { db });
  await app.register(leaderboardRoutes, { db });
  await app.register(memberRoutes, { db });
  await app.register(postRoutes, { db });
  await app.register(adminRecordRoutes, { db });
  await app.register(adminModerationRoutes, { db });
  app.addHook("onClose", async () => db.close());
  return app;
}
