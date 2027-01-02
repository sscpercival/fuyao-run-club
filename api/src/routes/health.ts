import type { FastifyPluginAsync } from "fastify";

export const healthRoutes: FastifyPluginAsync = async (app) => {
  app.get("/api/health", async (_request, reply) => {
    app.db.prepare("SELECT 1 AS ok").get();
    return reply.code(200).send({ ok: true, data: { status: "ok" } });
  });
};
