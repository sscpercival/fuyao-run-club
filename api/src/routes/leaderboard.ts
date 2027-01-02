import type { FastifyPluginAsync } from "fastify";
import { getLeaderboard, leaderboardQuerySchema } from "../leaderboard/index.js";

interface LeaderboardRoutesOptions {
  db: import("better-sqlite3").Database;
}

export const leaderboardRoutes: FastifyPluginAsync<LeaderboardRoutesOptions> = async (app, options) => {
  const { db } = options;

  app.get("/api/leaderboard", async (request, reply) => {
    const parsed = leaderboardQuerySchema.safeParse(request.query);
    if (!parsed.success) {
      return reply.code(400).send({
        ok: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "排行榜查询参数不合法：period 仅支持 week / month / all，limit 范围 1～100",
          details: parsed.error.issues,
        },
      });
    }
    const data = getLeaderboard(db, parsed.data);
    return reply.header("Cache-Control", "no-store").send({ ok: true, data });
  });
};
