import type { FastifyPluginAsync, FastifyRequest } from "fastify";
import {
  PostError,
  commentCreateSchema,
  createComment,
  createPost,
  getPost,
  listPosts,
  postCreateSchema,
  postIdParamSchema,
  postListQuerySchema,
} from "../posts/index.js";

interface PostRoutesOptions {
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

export const postRoutes: FastifyPluginAsync<PostRoutesOptions> = async (app, options) => {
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

  app.get("/api/posts", async (request, reply) => {
    const parsed = postListQuerySchema.safeParse(request.query);
    if (!parsed.success) {
      return reply.code(400).send(validationError("帖子查询参数不合法：tag 仅支持 gear / training / race / newbie，sort 仅支持 latest / hot", parsed.error.issues));
    }
    return reply.header("Cache-Control", "no-store").send({ ok: true, data: listPosts(db, parsed.data) });
  });

  app.get("/api/posts/:id", async (request, reply) => {
    const parsed = postIdParamSchema.safeParse(request.params);
    if (!parsed.success) {
      return reply.code(400).send(validationError("帖子 ID 不合法", parsed.error.issues));
    }
    try {
      return reply.header("Cache-Control", "no-store").send({ ok: true, data: getPost(db, parsed.data.id) });
    } catch (error) {
      if (error instanceof PostError) {
        return reply.code(error.statusCode).send({ ok: false, error: { code: error.code, message: error.message } });
      }
      throw error;
    }
  });

  app.post("/api/posts", async (request, reply) => {
    if (!allowWrite(request)) {
      return reply.header("Retry-After", "60").code(429).send({
        ok: false,
        error: { code: "TOO_MANY_REQUESTS", message: "发帖过于频繁，请稍后再试" },
      });
    }
    const parsed = postCreateSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send(validationError("发帖内容不合法：标题 2～80 字、正文 5～5000 字、标签须为装备/训练/赛事/新手问答，配图须为经本站上传的合法图片地址", parsed.error.issues));
    }
    try {
      return reply.code(201).send({ ok: true, data: createPost(db, parsed.data) });
    } catch (error) {
      if (error instanceof PostError) {
        return reply.code(error.statusCode).send({ ok: false, error: { code: error.code, message: error.message } });
      }
      throw error;
    }
  });

  app.post("/api/posts/:id/comments", async (request, reply) => {
    if (!allowWrite(request)) {
      return reply.header("Retry-After", "60").code(429).send({
        ok: false,
        error: { code: "TOO_MANY_REQUESTS", message: "评论过于频繁，请稍后再试" },
      });
    }
    const params = postIdParamSchema.safeParse(request.params);
    const body = commentCreateSchema.safeParse(request.body);
    if (!params.success || !body.success) {
      return reply.code(400).send(validationError(
        "评论内容不合法：请填写姓名、学号与 1～500 字的评论",
        [...(params.success ? [] : params.error.issues), ...(body.success ? [] : body.error.issues)],
      ));
    }
    try {
      return reply.code(201).send({ ok: true, data: createComment(db, params.data.id, body.data) });
    } catch (error) {
      if (error instanceof PostError) {
        return reply.code(error.statusCode).send({ ok: false, error: { code: error.code, message: error.message } });
      }
      throw error;
    }
  });
};
