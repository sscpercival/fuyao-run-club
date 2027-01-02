import { afterEach, describe, expect, it, vi } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../app.js";
import { utc8Date } from "../poems/index.js";

let app: FastifyInstance | undefined;
afterEach(async () => {
  await app?.close();
  app = undefined;
  vi.useRealTimers();
});

describe("GET /api/poems/today", () => {
  it("默认返回 UTC+8 当日诗句与统一响应", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2027-01-02T16:00:00.000Z"));
    app = await buildApp();
    const response = await app.inject({ method: "GET", url: "/api/poems/today" });
    expect(response.statusCode).toBe(200);
    const body = response.json();
    expect(body.ok).toBe(true);
    expect(body.data.date).toBe("2027-01-03");
    expect(body.data).toEqual(expect.objectContaining({ text: expect.any(String), author: expect.any(String), source: expect.any(String), imageUrl: expect.stringMatching(/^\/poems\/[a-z0-9-]+\.webp$/), shareText: expect.any(String) }));
    expect(utc8Date()).toBe("2027-01-03");
  });

  it("date 参数可复现选句", async () => {
    app = await buildApp();
    const first = await app.inject({ method: "GET", url: "/api/poems/today?date=2027-01-02" });
    const second = await app.inject({ method: "GET", url: "/api/poems/today?date=2027-01-02" });
    expect(first.json()).toEqual(second.json());
  });

  it("拒绝非法日期与格式", async () => {
    app = await buildApp();
    for (const url of ["/api/poems/today?date=2027-02-30", "/api/poems/today?date=2027-1-2", "/api/poems/today?date=hello"]) {
      const response = await app.inject({ method: "GET", url });
      expect(response.statusCode).toBe(400);
      expect(response.json().ok).toBe(false);
    }
  });
});
