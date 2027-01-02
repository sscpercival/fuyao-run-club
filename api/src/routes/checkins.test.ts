import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { FastifyInstance } from "fastify";
import sharp from "sharp";
import { buildApp } from "../app.js";
import { createCheckin } from "../checkins/index.js";
import { shanghaiDateString } from "../time/index.js";

const BOUNDARY = "----FuyaoCheckinBoundary";

let app: FastifyInstance | undefined;
let uploadDir: string;

function buildMultipart(fields: Record<string, string>, file: { filename: string; contentType: string; data: Buffer }) {
  const chunks: Buffer[] = [];
  for (const [name, value] of Object.entries(fields)) {
    chunks.push(Buffer.from(`--${BOUNDARY}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`));
  }
  chunks.push(
    Buffer.from(
      `--${BOUNDARY}\r\nContent-Disposition: form-data; name="file"; filename="${file.filename}"\r\nContent-Type: ${file.contentType}\r\n\r\n`,
    ),
  );
  chunks.push(file.data);
  chunks.push(Buffer.from(`\r\n--${BOUNDARY}--\r\n`));
  return { payload: Buffer.concat(chunks), headers: { "content-type": `multipart/form-data; boundary=${BOUNDARY}` } };
}

async function uploadPhoto(purpose: "checkin" | "run"): Promise<string> {
  const jpeg = await sharp({ create: { width: 64, height: 64, channels: 3, background: { r: 200, g: 120, b: 60 } } })
    .jpeg()
    .toBuffer();
  const { payload, headers } = buildMultipart({ purpose }, { filename: "site.jpg", contentType: "image/jpeg", data: jpeg });
  const response = await app!.inject({ method: "POST", url: "/api/uploads", payload, headers });
  expect(response.statusCode).toBe(201);
  return response.json().data.url as string;
}

async function postCheckin(payload: Record<string, unknown>) {
  return app!.inject({ method: "POST", url: "/api/checkins", payload });
}

beforeEach(async () => {
  uploadDir = mkdtempSync(join(tmpdir(), "fuyao-checkin-test-"));
  app = await buildApp({ databasePath: ":memory:", uploadDir });
});

afterEach(async () => {
  await app?.close();
  app = undefined;
  rmSync(uploadDir, { recursive: true, force: true });
});

describe("POST /api/checkins", () => {
  it("首次打卡成功建档并按北京时间记录日期", async () => {
    const photoUrl = await uploadPhoto("checkin");
    const response = await postCheckin({ studentId: "20240001", name: "张三", photoUrl, note: "清晨操场" });

    expect(response.statusCode).toBe(201);
    const body = response.json();
    expect(body.ok).toBe(true);
    expect(body.data).toMatchObject({
      studentId: "20240001",
      name: "张三",
      photoUrl,
      note: "清晨操场",
      activityId: null,
      checkinDate: shanghaiDateString(),
    });

    const member = app!.db.prepare("SELECT name FROM members WHERE student_id = ?").get("20240001") as { name: string };
    expect(member.name).toBe("张三");
  });

  it("同一学号同一天重复打卡被拒，返回 409 ALREADY_CHECKED_IN", async () => {
    const photoUrl = await uploadPhoto("checkin");
    const first = await postCheckin({ studentId: "20240001", name: "张三", photoUrl });
    expect(first.statusCode).toBe(201);

    const second = await postCheckin({ studentId: "20240001", name: "张三", photoUrl });
    expect(second.statusCode).toBe(409);
    expect(second.json()).toMatchObject({
      ok: false,
      error: { code: "ALREADY_CHECKED_IN" },
    });

    const count = app!.db.prepare("SELECT COUNT(*) AS total FROM checkins").get() as { total: number };
    expect(count.total).toBe(1);
  });

  it("缺少到场照片或使用外链照片地址时被拒", async () => {
    const missing = await postCheckin({ studentId: "20240002", name: "李四" });
    expect(missing.statusCode).toBe(400);
    expect(missing.json().error.code).toBe("VALIDATION_ERROR");
    expect(missing.json().error.message).toContain("照片");

    const external = await postCheckin({
      studentId: "20240002",
      name: "李四",
      photoUrl: "https://example.com/checkin.jpg",
    });
    expect(external.statusCode).toBe(400);
    expect(external.json().error.code).toBe("VALIDATION_ERROR");
  });

  it("学号已建档但姓名不一致时返回 400", async () => {
    const photoUrl = await uploadPhoto("checkin");
    await postCheckin({ studentId: "20240001", name: "张三", photoUrl });
    const mismatch = await postCheckin({
      studentId: "20240001",
      name: "王五",
      photoUrl,
      activityId: null,
    });
    expect(mismatch.statusCode).toBe(400);
    expect(mismatch.json().error.message).toContain("姓名与学号档案不一致");
  });

  it("关联不存在的活动返回 404", async () => {
    const photoUrl = await uploadPhoto("checkin");
    const response = await postCheckin({ studentId: "20240003", name: "赵六", photoUrl, activityId: 9999 });
    expect(response.statusCode).toBe(404);
    expect(response.json().error.code).toBe("NOT_FOUND");
  });

  it("次日可再次打卡（每人每天一次而非终身一次）", async () => {
    const photoUrl = await uploadPhoto("checkin");
    const today = new Date();
    const first = await postCheckin({ studentId: "20240004", name: "孙七", photoUrl });
    expect(first.statusCode).toBe(201);

    const tomorrow = new Date(today.getTime() + 24 * 3600_000);
    const next = createCheckin(
      app!.db,
      { studentId: "20240004", name: "孙七", photoUrl, note: "第二天" },
      tomorrow,
    );
    expect(next.checkinDate).toBe(shanghaiDateString(tomorrow));
    expect(next.checkinDate).not.toBe(shanghaiDateString(today));
  });
});
