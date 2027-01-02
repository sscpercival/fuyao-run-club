import type { FastifyPluginAsync, FastifyRequest } from "fastify";
import {
  ActivityError,
  activityIdParamSchema,
  activityListQuerySchema,
  cancelRegistration,
  cancellationSchema,
  getActivity,
  listActivities,
  registerForActivity,
  registrationSchema,
} from "../activities/index.js";

interface ActivityRoutesOptions {
  db: import("better-sqlite3").Database;
}

const WRITE_WINDOW_MS = 60_000;
const WRITE_LIMIT = 60;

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

export const activityRoutes: FastifyPluginAsync<ActivityRoutesOptions> = async (app, options) => {
  const { db } = options;
  const writeAttempts = new Map<string, number[]>();

  function allowWrite(request: FastifyRequest): boolean {
    const now = Date.now();
    const recent = (writeAttempts.get(request.ip) ?? []).filter((timestamp) => now - timestamp < WRITE_WINDOW_MS);
    if (recent.length >= WRITE_LIMIT) {
      writeAttempts.set(request.ip, recent);
      return false;
    }
    recent.push(now);
    writeAttempts.set(request.ip, recent);
    return true;
  }

  app.get("/api/activities", async (request, reply) => {
    const parsed = activityListQuerySchema.safeParse(request.query);
    if (!parsed.success) {
      return reply.code(400).send(validationError("活动查询参数不合法", parsed.error.issues));
    }
    const data = listActivities(db, parsed.data);
    return reply.header("Cache-Control", "no-store").send({ ok: true, data });
  });

  app.get("/api/activities/:id", async (request, reply) => {
    const parsed = activityIdParamSchema.safeParse(request.params);
    if (!parsed.success) {
      return reply.code(400).send(validationError("活动 ID 不合法", parsed.error.issues));
    }
    try {
      const data = getActivity(db, parsed.data.id);
      return reply.header("Cache-Control", "no-store").send({ ok: true, data });
    } catch (error) {
      if (error instanceof ActivityError) {
        return reply.code(error.statusCode).send({ ok: false, error: { code: error.code, message: error.message } });
      }
      throw error;
    }
  });

  app.post("/api/activities/:id/registrations", async (request, reply) => {
    if (!allowWrite(request)) {
      return reply.header("Retry-After", "60").code(429).send({
        ok: false,
        error: { code: "TOO_MANY_REQUESTS", message: "提交过于频繁，请稍后再试" },
      });
    }
    const params = activityIdParamSchema.safeParse(request.params);
    const body = registrationSchema.safeParse(request.body);
    if (!params.success || !body.success) {
      return reply.code(400).send(validationError("报名参数不合法", [...(params.success ? [] : params.error.issues), ...(body.success ? [] : body.error.issues)]));
    }
    try {
      const data = registerForActivity(db, params.data.id, body.data);
      return reply.code(201).send({ ok: true, data });
    } catch (error) {
      if (error instanceof ActivityError) {
        return reply.code(error.statusCode).send({ ok: false, error: { code: error.code, message: error.message } });
      }
      throw error;
    }
  });

  app.delete("/api/activities/:id/registrations", async (request, reply) => {
    if (!allowWrite(request)) {
      return reply.header("Retry-After", "60").code(429).send({
        ok: false,
        error: { code: "TOO_MANY_REQUESTS", message: "提交过于频繁，请稍后再试" },
      });
    }
    const params = activityIdParamSchema.safeParse(request.params);
    const body = cancellationSchema.safeParse(request.body);
    if (!params.success || !body.success) {
      return reply.code(400).send(validationError("取消报名参数不合法", [...(params.success ? [] : params.error.issues), ...(body.success ? [] : body.error.issues)]));
    }
    try {
      const data = cancelRegistration(db, params.data.id, body.data.studentId);
      return reply.send({ ok: true, data });
    } catch (error) {
      if (error instanceof ActivityError) {
        return reply.code(error.statusCode).send({ ok: false, error: { code: error.code, message: error.message } });
      }
      throw error;
    }
  });
};
