import type { FastifyPluginAsync } from "fastify";
import { requireAdmin } from "../auth/index.js";
import {
  adminActivityListQuerySchema,
  adminActivityPatchSchema,
  adminActivitySchema,
  cancelAdminActivity,
  createAdminActivity,
  getAdminActivity,
  listAdminActivities,
  listAdminRegistrations,
  registrationExportQuerySchema,
  registrationsCsv,
  updateAdminActivity,
} from "../activities/admin.js";
import { ActivityError, activityIdParamSchema } from "../activities/index.js";

interface AdminActivityRoutesOptions {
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

export const adminActivityRoutes: FastifyPluginAsync<AdminActivityRoutesOptions> = async (app, options) => {
  const { db } = options;

  app.get("/api/admin/activities", async (request, reply) => {
    const admin = requireAdmin(db, request, reply);
    if (!admin) return reply;
    const parsed = adminActivityListQuerySchema.safeParse(request.query);
    if (!parsed.success) return reply.code(400).send(validationError("活动查询参数不合法", parsed.error.issues));
    return reply.header("Cache-Control", "no-store").send({ ok: true, data: listAdminActivities(db, parsed.data) });
  });

  app.post("/api/admin/activities", async (request, reply) => {
    const admin = requireAdmin(db, request, reply);
    if (!admin) return reply;
    const parsed = adminActivitySchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send(validationError("活动信息不合法，请检查时间、人数与配速组", parsed.error.issues));
    try {
      return reply.code(201).send({ ok: true, data: createAdminActivity(db, parsed.data, admin.id) });
    } catch (error) {
      if (error instanceof ActivityError) {
        return reply.code(error.statusCode).send({ ok: false, error: { code: error.code, message: error.message } });
      }
      throw error;
    }
  });

  app.get("/api/admin/activities/:id", async (request, reply) => {
    const admin = requireAdmin(db, request, reply);
    if (!admin) return reply;
    const parsed = activityIdParamSchema.safeParse(request.params);
    if (!parsed.success) return reply.code(400).send(validationError("活动 ID 不合法", parsed.error.issues));
    try {
      return reply.header("Cache-Control", "no-store").send({ ok: true, data: getAdminActivity(db, parsed.data.id) });
    } catch (error) {
      if (error instanceof ActivityError) {
        return reply.code(error.statusCode).send({ ok: false, error: { code: error.code, message: error.message } });
      }
      throw error;
    }
  });

  app.patch("/api/admin/activities/:id", async (request, reply) => {
    const admin = requireAdmin(db, request, reply);
    if (!admin) return reply;
    const params = activityIdParamSchema.safeParse(request.params);
    const body = adminActivityPatchSchema.safeParse(request.body);
    if (!params.success || !body.success) {
      return reply.code(400).send(validationError("活动更新参数不合法", [...(params.success ? [] : params.error.issues), ...(body.success ? [] : body.error.issues)]));
    }
    try {
      return reply.send({ ok: true, data: updateAdminActivity(db, params.data.id, body.data, admin.id) });
    } catch (error) {
      if (error instanceof ActivityError) {
        return reply.code(error.statusCode).send({ ok: false, error: { code: error.code, message: error.message } });
      }
      if (error instanceof Error && error.name === "ZodError") {
        return reply.code(400).send(validationError("活动更新后的时间或字段不合法"));
      }
      throw error;
    }
  });

  app.delete("/api/admin/activities/:id", async (request, reply) => {
    const admin = requireAdmin(db, request, reply);
    if (!admin) return reply;
    const parsed = activityIdParamSchema.safeParse(request.params);
    if (!parsed.success) return reply.code(400).send(validationError("活动 ID 不合法", parsed.error.issues));
    try {
      return reply.send({ ok: true, data: cancelAdminActivity(db, parsed.data.id, admin.id) });
    } catch (error) {
      if (error instanceof ActivityError) {
        return reply.code(error.statusCode).send({ ok: false, error: { code: error.code, message: error.message } });
      }
      throw error;
    }
  });

  app.get("/api/admin/activities/:id/registrations", async (request, reply) => {
    const admin = requireAdmin(db, request, reply);
    if (!admin) return reply;
    const params = activityIdParamSchema.safeParse(request.params);
    const query = registrationExportQuerySchema.safeParse(request.query);
    if (!params.success || !query.success) {
      return reply.code(400).send(validationError("报名名单查询参数不合法", [...(params.success ? [] : params.error.issues), ...(query.success ? [] : query.error.issues)]));
    }
    try {
      const rows = listAdminRegistrations(db, params.data.id);
      if (query.data.format === "csv") {
        return reply
          .header("Content-Type", "text/csv; charset=utf-8")
          .header("Content-Disposition", `attachment; filename="activity-${params.data.id}-registrations.csv"; filename*=UTF-8''activity-${params.data.id}-registrations.csv`)
          .send(registrationsCsv(rows));
      }
      return reply.header("Cache-Control", "no-store").send({ ok: true, data: { items: rows, total: rows.length } });
    } catch (error) {
      if (error instanceof ActivityError) {
        return reply.code(error.statusCode).send({ ok: false, error: { code: error.code, message: error.message } });
      }
      throw error;
    }
  });
};
