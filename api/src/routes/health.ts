import type { FastifyPluginAsync } from "fastify";
import { openDatabase } from "../db/index.js";

interface HealthOptions {
  databasePath?: string;
}

export const healthRoutes: FastifyPluginAsync<HealthOptions> = async (app, options) => {
  app.get("/api/health", async (_request, reply) => {
    const db = openDatabase(options.databasePath ?? ":memory:");
    try {
      db.prepare("SELECT 1 AS ok").get();
      return reply.code(200).send({ ok: true, data: { status: "ok" } });
    } finally {
      db.close();
    }
  });
};
