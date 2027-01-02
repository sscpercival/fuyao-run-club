import type { FastifyPluginAsync, FastifyReply } from "fastify";
import { requireAdmin } from "../auth/index.js";
import { AdminError } from "../admin/errors.js";
import { auditLogQuerySchema, listAuditLogs } from "../admin/audit.js";
import { getAdminOverview } from "../admin/overview.js";
import {
  adminCheckinQuerySchema,
  adminCheckinsCsv,
  adminMemberQuerySchema,
  adminRecordIdParamSchema,
  adminRunQuerySchema,
  adminRunsCsv,
  listAdminCheckins,
  listAdminMembers,
  listAdminRuns,
  runStatusSchema,
  runVerifySchema,
  setAdminRunStatus,
  verifyAdminRun,
} from "../admin/records.js";

interface AdminRecordRoutesOptions {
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

function sendCsv(reply: FastifyReply, filename: string, csv: string) {
  return reply
    .header("Content-Type", "text/csv; charset=utf-8")
    .header("Content-Disposition", `attachment; filename="${filename}"; filename*=UTF-8''${filename}`)
    .send(csv);
}

export const adminRecordRoutes: FastifyPluginAsync<AdminRecordRoutesOptions> = async (app, options) => {
  const { db } = options;

  app.get("/api/admin/overview", async (request, reply) => {
    const admin = requireAdmin(db, request, reply);
    if (!admin) return reply;
    return reply.header("Cache-Control", "no-store").send({ ok: true, data: getAdminOverview(db) });
  });

  app.get("/api/admin/checkins", async (request, reply) => {
    const admin = requireAdmin(db, request, reply);
    if (!admin) return reply;
    const parsed = adminCheckinQuerySchema.safeParse(request.query);
    if (!parsed.success) {
      return reply.code(400).send(validationError("打卡记录查询参数不合法：date 需为 YYYY-MM-DD，activityId 为正整数", parsed.error.issues));
    }
    if (parsed.data.format === "csv") {
      return sendCsv(reply, "checkins.csv", adminCheckinsCsv(db, parsed.data));
    }
    return reply.header("Cache-Control", "no-store").send({ ok: true, data: listAdminCheckins(db, parsed.data) });
  });

  app.get("/api/admin/runs", async (request, reply) => {
    const admin = requireAdmin(db, request, reply);
    if (!admin) return reply;
    const parsed = adminRunQuerySchema.safeParse(request.query);
    if (!parsed.success) {
      return reply.code(400).send(validationError("里程记录查询参数不合法：verifyState、status、anomaly（true/false）", parsed.error.issues));
    }
    if (parsed.data.format === "csv") {
      return sendCsv(reply, "runs.csv", adminRunsCsv(db, parsed.data));
    }
    return reply.header("Cache-Control", "no-store").send({ ok: true, data: listAdminRuns(db, parsed.data) });
  });

  app.patch("/api/admin/runs/:id/verify", async (request, reply) => {
    const admin = requireAdmin(db, request, reply);
    if (!admin) return reply;
    const params = adminRecordIdParamSchema.safeParse(request.params);
    const body = runVerifySchema.safeParse(request.body);
    if (!params.success || !body.success) {
      return reply.code(400).send(validationError("核验参数不合法：action 仅支持 verify / flag，备注不超过 500 字", [
        ...(params.success ? [] : params.error.issues),
        ...(body.success ? [] : body.error.issues),
      ]));
    }
    try {
      return reply.send({ ok: true, data: verifyAdminRun(db, params.data.id, body.data, admin.id) });
    } catch (error) {
      if (error instanceof AdminError) {
        return reply.code(error.statusCode).send({ ok: false, error: { code: error.code, message: error.message } });
      }
      throw error;
    }
  });

  app.patch("/api/admin/runs/:id/status", async (request, reply) => {
    const admin = requireAdmin(db, request, reply);
    if (!admin) return reply;
    const params = adminRecordIdParamSchema.safeParse(request.params);
    const body = runStatusSchema.safeParse(request.body);
    if (!params.success || !body.success) {
      return reply.code(400).send(validationError("下线/恢复参数不合法：status 仅支持 removed / published", [
        ...(params.success ? [] : params.error.issues),
        ...(body.success ? [] : body.error.issues),
      ]));
    }
    try {
      return reply.send({ ok: true, data: setAdminRunStatus(db, params.data.id, body.data, admin.id) });
    } catch (error) {
      if (error instanceof AdminError) {
        return reply.code(error.statusCode).send({ ok: false, error: { code: error.code, message: error.message } });
      }
      throw error;
    }
  });

  app.get("/api/admin/members", async (request, reply) => {
    const admin = requireAdmin(db, request, reply);
    if (!admin) return reply;
    const parsed = adminMemberQuerySchema.safeParse(request.query);
    if (!parsed.success) {
      return reply.code(400).send(validationError("成员查询参数不合法", parsed.error.issues));
    }
    return reply.header("Cache-Control", "no-store").send({ ok: true, data: listAdminMembers(db, parsed.data) });
  });

  app.get("/api/admin/audit-logs", async (request, reply) => {
    const admin = requireAdmin(db, request, reply);
    if (!admin) return reply;
    const parsed = auditLogQuerySchema.safeParse(request.query);
    if (!parsed.success) {
      return reply.code(400).send(validationError("审计日志查询参数不合法", parsed.error.issues));
    }
    return reply.header("Cache-Control", "no-store").send({ ok: true, data: listAuditLogs(db, parsed.data) });
  });
};
