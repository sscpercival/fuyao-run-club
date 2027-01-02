import { createHash, randomBytes } from "node:crypto";
import type { FastifyReply, FastifyRequest } from "fastify";
import type Database from "better-sqlite3";

export const SESSION_COOKIE = "fuyao_session";
const SESSION_SECONDS = 60 * 60 * 12;

export function createSession(db: Database.Database, adminId: number): string {
  const token = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  db.prepare("INSERT INTO admin_sessions (token_hash, admin_id, expires_at) VALUES (?, ?, datetime('now', '+12 hours'))")
    .run(tokenHash, adminId);
  return token;
}

export function setSessionCookie(reply: FastifyReply, token: string, production: boolean): void {
  reply.header("set-cookie", `${SESSION_COOKIE}=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${SESSION_SECONDS}${production ? "; Secure" : ""}`);
}

export function destroySession(db: Database.Database, request: FastifyRequest, reply: FastifyReply): void {
  const token = request.cookies[SESSION_COOKIE];
  if (token) {
    db.prepare("DELETE FROM admin_sessions WHERE token_hash = ?").run(createHash("sha256").update(token).digest("hex"));
  }
  reply.header("set-cookie", `${SESSION_COOKIE}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0`).code(204).send();
}

export function requireAdmin(db: Database.Database, request: FastifyRequest, reply: FastifyReply): { id: number; username: string } | null {
  const token = request.cookies[SESSION_COOKIE];
  if (!token) {
    reply.code(401).send({ ok: false, error: { code: "UNAUTHORIZED", message: "请先登录管理员账号" } });
    return null;
  }
  const admin = db.prepare(`SELECT a.id, a.username FROM admin_sessions s JOIN admins a ON a.id = s.admin_id
    WHERE s.token_hash = ? AND s.expires_at > datetime('now')`).get(createHash("sha256").update(token).digest("hex")) as { id: number; username: string } | undefined;
  if (!admin) {
    reply.code(401).send({ ok: false, error: { code: "UNAUTHORIZED", message: "登录已过期，请重新登录" } });
    return null;
  }
  return admin;
}
