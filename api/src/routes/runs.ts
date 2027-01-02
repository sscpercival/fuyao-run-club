import type { FastifyPluginAsync, FastifyRequest } from "fastify";
import { RunError, createRun, runSchema } from "../runs/index.js";

interface RunRoutesOptions {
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

export const runRoutes: FastifyPluginAsync<RunRoutesOptions> = async (app, options) => {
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

  app.post("/api/runs", async (request, reply) => {
    if (!allowWrite(request)) {
      return reply.header("Retry-After", "60").code(429).send({
        ok: false,
        error: { code: "TOO_MANY_REQUESTS", message: "提交过于频繁，请稍后再试" },
      });
    }
    const parsed = runSchema.safeParse(request.body);
    if (!parsed.success) {
      const missingPhoto = parsed.error.issues.some((issue) => issue.path[0] === "photoUrl");
      return reply
        .code(400)
        .send(validationError(missingPhoto ? "请上传运动软件记录截图" : "里程提交参数不合法", parsed.error.issues));
    }
    try {
      const data = createRun(db, parsed.data);
      return reply.code(201).send({ ok: true, data });
    } catch (error) {
      if (error instanceof RunError) {
        return reply.code(error.statusCode).send({ ok: false, error: { code: error.code, message: error.message } });
      }
      throw error;
    }
  });
};
