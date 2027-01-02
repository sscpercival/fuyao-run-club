import type { FastifyPluginAsync } from "fastify";
import { requireAdmin } from "../auth/index.js";
import { getTheme, saveTheme } from "../theme/repository.js";
import { themeSchema, themeValidationError } from "../theme/index.js";

interface ThemeOptions {
  db: import("better-sqlite3").Database;
}

export const themeRoutes: FastifyPluginAsync<ThemeOptions> = async (app, options) => {
  const { db } = options;

  app.get("/api/theme", async (_request, reply) => reply.header("Cache-Control", "no-store").send({ ok: true, data: getTheme(db) }));

  app.get("/api/admin/theme", async (request, reply) => {
    const admin = requireAdmin(db, request, reply);
    if (!admin) return reply;
    return reply.header("Cache-Control", "no-store").send({ ok: true, data: getTheme(db) });
  });

  app.patch("/api/admin/theme", async (request, reply) => {
    const admin = requireAdmin(db, request, reply);
    if (!admin) return reply;
    const parsed = themeSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ ok: false, error: { code: "VALIDATION_ERROR", message: "主题格式不正确，请使用 6 位十六进制色值" } });
    }
    const contrastError = themeValidationError(parsed.data);
    if (contrastError) {
      return reply.code(400).send({ ok: false, error: { code: "VALIDATION_ERROR", message: contrastError } });
    }
    saveTheme(db, parsed.data, admin.id);
    return reply.send({ ok: true, data: getTheme(db) });
  });
};
