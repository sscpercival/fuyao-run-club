import type { FastifyPluginAsync } from "fastify";
import argon2 from "argon2";
import { z } from "zod";
import { createSession, destroySession, requireAdmin, setSessionCookie } from "./index.js";

interface AuthOptions {
  db: import("better-sqlite3").Database;
  production: boolean;
}

const loginSchema = z.object({ username: z.string().min(1).max(50), password: z.string().min(1).max(200) });

export const authRoutes: FastifyPluginAsync<AuthOptions> = async (app, options) => {
  const { db } = options;

  app.post("/api/admin/login", async (request, reply) => {
    const parsed = loginSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ ok: false, error: { code: "VALIDATION_ERROR", message: "请输入账号与密码" } });
    }
    const admin = db.prepare("SELECT id, username, password_hash FROM admins WHERE username = ?").get(parsed.data.username) as { id: number; username: string; password_hash: string } | undefined;
    if (!admin || !(await argon2.verify(admin.password_hash, parsed.data.password))) {
      return reply.code(401).send({ ok: false, error: { code: "UNAUTHORIZED", message: "账号或密码不正确" } });
    }
    setSessionCookie(reply, createSession(db, admin.id), options.production);
    return reply.send({ ok: true, data: { id: admin.id, username: admin.username } });
  });

  app.post("/api/admin/logout", async (request, reply) => destroySession(db, request, reply));

  app.get("/api/admin/me", async (request, reply) => {
    const admin = requireAdmin(db, request, reply);
    if (!admin) return reply;
    return reply.send({ ok: true, data: admin });
  });
};
