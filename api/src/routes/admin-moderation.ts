import type { FastifyPluginAsync } from "fastify";
import { requireAdmin } from "../auth/index.js";
import { AdminError } from "../admin/errors.js";
import { listAdminPosts, removeAdminComment, removeAdminPost } from "../admin/moderation.js";
import { adminPostQuerySchema, adminRecordIdParamSchema } from "../admin/records.js";

interface AdminModerationRoutesOptions {
  db: import("better-sqlite3").Database;
}

function validationError(message: string, details?: unknown) {
  return {
    ok: false as const,
    error: {
      code: "VALIDATION_ERROR",
      message,
      ...(details === undefined ? {} : { details }),
    },
  };
}

export const adminModerationRoutes: FastifyPluginAsync<AdminModerationRoutesOptions> = async (app, options) => {
  const { db } = options;

  app.get("/api/admin/posts", async (request, reply) => {
    const admin = requireAdmin(db, request, reply);
    if (!admin) return reply;
    const parsed = adminPostQuerySchema.safeParse(request.query);
    if (!parsed.success) {
      return reply.code(400).send(validationError("帖子查询参数不合法", parsed.error.issues));
    }
    return reply.header("Cache-Control", "no-store").send({ ok: true, data: listAdminPosts(db, parsed.data) });
  });

  app.delete("/api/admin/posts/:id", async (request, reply) => {
    const admin = requireAdmin(db, request, reply);
    if (!admin) return reply;
    const parsed = adminRecordIdParamSchema.safeParse(request.params);
    if (!parsed.success) {
      return reply.code(400).send(validationError("帖子 ID 不合法", parsed.error.issues));
    }
    try {
      return reply.send({ ok: true, data: removeAdminPost(db, parsed.data.id, admin.id) });
    } catch (error) {
      if (error instanceof AdminError) {
        return reply.code(error.statusCode).send({ ok: false, error: { code: error.code, message: error.message } });
      }
      throw error;
    }
  });

  app.delete("/api/admin/comments/:id", async (request, reply) => {
    const admin = requireAdmin(db, request, reply);
    if (!admin) return reply;
    const parsed = adminRecordIdParamSchema.safeParse(request.params);
    if (!parsed.success) {
      return reply.code(400).send(validationError("评论 ID 不合法", parsed.error.issues));
    }
    try {
      return reply.send({ ok: true, data: removeAdminComment(db, parsed.data.id, admin.id) });
    } catch (error) {
      if (error instanceof AdminError) {
        return reply.code(error.statusCode).send({ ok: false, error: { code: error.code, message: error.message } });
      }
      throw error;
    }
  });
};
