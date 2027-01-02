import { afterEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../app.js";
import { ensureAdmin } from "../admin.js";
import { defaultTheme, themePresets } from "../theme/index.js";

let app: FastifyInstance | undefined;

afterEach(async () => {
  await app?.close();
  app = undefined;
});

async function login(): Promise<string> {
  app = await buildApp({ adminUsername: "admin", adminPassword: "test-password-123" });
  await ensureAdmin(app.db, { username: "admin", password: "test-password-123" });
  const response = await app.inject({ method: "POST", url: "/api/admin/login", payload: { username: "admin", password: "test-password-123" } });
  expect(response.statusCode).toBe(200);
  return `fuyao_session=${response.cookies[0]!.value}`;
}

describe("主题接口", () => {
  it("公开接口返回默认主题", async () => {
    app = await buildApp();
    const response = await app.inject({ method: "GET", url: "/api/theme" });
    expect(response.statusCode).toBe(200);
    expect(response.json().data).toEqual(defaultTheme);
    expect(response.headers["cache-control"]).toBe("no-store");
  });

  it("管理接口拒绝未登录请求", async () => {
    app = await buildApp();
    for (const method of ["GET", "PATCH"] as const) {
      const response = await app.inject({ method, url: "/api/admin/theme" });
      expect(response.statusCode).toBe(401);
    }
  });

  it("管理员保存主题后写入审计日志，并立即公开生效", async () => {
    const cookie = await login();
    const theme = { preset: themePresets[1].id, ...themePresets[1].colors };
    const saved = await app!.inject({ method: "PATCH", url: "/api/admin/theme", headers: { cookie }, payload: theme });
    expect(saved.statusCode).toBe(200);
    expect(saved.json().data).toEqual(theme);
    const audit = app!.db.prepare("SELECT action, admin_id, target_id FROM audit_logs").get();
    expect(audit).toEqual({ action: "theme.update", admin_id: 1, target_id: "1" });

    const publicTheme = await app!.inject({ method: "GET", url: "/api/theme" });
    expect(publicTheme.json().data).toEqual(theme);
  });

  it("拒绝低对比度配色且不写入数据库", async () => {
    const cookie = await login();
    const response = await app!.inject({ method: "PATCH", url: "/api/admin/theme", headers: { cookie }, payload: { ...defaultTheme, paper: "#152A38" } });
    expect(response.statusCode).toBe(400);
    expect(response.json().error.message).toContain("对比度不足");
    expect(app!.db.prepare("SELECT COUNT(*) AS count FROM audit_logs").get()).toEqual({ count: 0 });
  });

  it("拒绝非法色值", async () => {
    const cookie = await login();
    const response = await app!.inject({ method: "PATCH", url: "/api/admin/theme", headers: { cookie }, payload: { ...defaultTheme, ink: "red" } });
    expect(response.statusCode).toBe(400);
  });
});
