import type { FastifyPluginAsync } from "fastify";
import { dayIndexForDate, poemResponse, todayQuerySchema, utc8Date } from "../poems/index.js";

export const poemRoutes: FastifyPluginAsync = async (app) => {
  app.get("/api/poems/today", async (request, reply) => {
    const parsed = todayQuerySchema.safeParse(request.query);
    if (!parsed.success) {
      return reply.code(400).send({ ok: false, error: { code: "VALIDATION_ERROR", message: "date 必须为 YYYY-MM-DD 格式" } });
    }
    const date = parsed.data.date ?? utc8Date();
    try {
      dayIndexForDate(date);
    } catch {
      return reply.code(400).send({ ok: false, error: { code: "VALIDATION_ERROR", message: "date 不是有效日期" } });
    }
    return reply.header("Cache-Control", "no-store").send({ ok: true, data: poemResponse(date) });
  });
};
