import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { getMemberProfile } from "../members/profile.js";

interface MemberRoutesOptions {
  db: import("better-sqlite3").Database;
}

const memberParamSchema = z.object({
  studentId: z.string().trim().min(4).max(20),
});

export const memberRoutes: FastifyPluginAsync<MemberRoutesOptions> = async (app, options) => {
  const { db } = options;

  app.get("/api/members/:studentId", async (request, reply) => {
    const parsed = memberParamSchema.safeParse(request.params);
    if (!parsed.success) {
      return reply.code(400).send({
        ok: false,
        error: { code: "VALIDATION_ERROR", message: "学号格式不正确，请填写 4～20 位学号" },
      });
    }
    const profile = getMemberProfile(db, parsed.data.studentId);
    if (!profile) {
      return reply.code(404).send({
        ok: false,
        error: { code: "NOT_FOUND", message: "未找到该学号的档案，请确认学号是否正确，或先参加一次活动、打卡或提交里程" },
      });
    }
    return reply.header("Cache-Control", "no-store").send({ ok: true, data: profile });
  });
};
