import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { FastifyInstance } from "fastify";
import sharp from "sharp";
import { buildApp } from "../app.js";
import { shanghaiDateString } from "../time/index.js";

const BOUNDARY = "----FuyaoRunBoundary";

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

async function uploadScreenshot(): Promise<string> {
  const jpeg = await sharp({ create: { width: 64, height: 64, channels: 3, background: { r: 40, g: 80, b: 120 } } })
    .jpeg()
    .toBuffer();
  const { payload, headers } = buildMultipart({ purpose: "run" }, { filename: "screenshot.jpg", contentType: "image/jpeg", data: jpeg });
  const response = await app!.inject({ method: "POST", url: "/api/uploads", payload, headers });
  expect(response.statusCode).toBe(201);
  return response.json().data.url as string;
}

async function postRun(payload: Record<string, unknown>) {
  return app!.inject({ method: "POST", url: "/api/runs", payload });
}

function validRun(photoUrl: string, overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    studentId: "20240001",
    name: "张三",
    distanceKm: 5,
    durationSec: 1800,
    runDate: shanghaiDateString(),
    photoUrl,
    ...overrides,
  };
}

beforeEach(async () => {
  uploadDir = mkdtempSync(join(tmpdir(), "fuyao-run-test-"));
  app = await buildApp({ databasePath: ":memory:", uploadDir });
});

afterEach(async () => {
  await app?.close();
  app = undefined;
  rmSync(uploadDir, { recursive: true, force: true });
});

describe("POST /api/runs", () => {
  it("提交成功即发布为 unverified，计算配速并立即进入 v_leaderboard", async () => {
    const photoUrl = await uploadScreenshot();
    const response = await postRun(
      validRun(photoUrl, {
        distanceKm: 5,
        durationSec: 1800,
        cadenceSpm: 178,
        heartRateBpm: 152,
        caloriesKcal: 320.5,
        note: "江边晨跑",
      }),
    );

    expect(response.statusCode).toBe(201);
    const body = response.json();
    expect(body.ok).toBe(true);
    expect(body.data).toMatchObject({
      studentId: "20240001",
      name: "张三",
      distanceKm: 5,
      durationSec: 1800,
      paceSecPerKm: 360,
      runDate: shanghaiDateString(),
      photoUrl,
      cadenceSpm: 178,
      heartRateBpm: 152,
      caloriesKcal: 320.5,
      note: "江边晨跑",
      status: "published",
      verifyState: "unverified",
    });

    const board = app!.db.prepare("SELECT * FROM v_leaderboard WHERE student_id = ?").get("20240001") as {
      name: string;
      total_km: number;
      run_count: number;
      best_pace_sec_per_km: number;
    };
    expect(board).toMatchObject({ name: "张三", total_km: 5, run_count: 1, best_pace_sec_per_km: 360 });
  });

  it("缺少运动软件截图时被拒，不写入任何记录", async () => {
    const payload = validRun("");
    delete payload.photoUrl;
    const response = await postRun(payload);
    expect(response.statusCode).toBe(400);
    expect(response.json().error.code).toBe("VALIDATION_ERROR");
    expect(response.json().error.message).toContain("截图");

    const count = app!.db.prepare("SELECT COUNT(*) AS total FROM runs").get() as { total: number };
    expect(count.total).toBe(0);
  });

  it("外链或非本服务上传的截图地址被拒", async () => {
    const response = await postRun(validRun("https://example.com/keep-run.png"));
    expect(response.statusCode).toBe(400);
    expect(response.json().error.code).toBe("VALIDATION_ERROR");
  });

  it("距离不合法（0、负数、超过 200km、非数字）时被拒", async () => {
    const photoUrl = await uploadScreenshot();
    for (const distanceKm of [0, -3, 200.01, "5"]) {
      const response = await postRun(validRun(photoUrl, { distanceKm }));
      expect(response.statusCode).toBe(400);
      expect(response.json().error.code).toBe("VALIDATION_ERROR");
    }
    const count = app!.db.prepare("SELECT COUNT(*) AS total FROM runs").get() as { total: number };
    expect(count.total).toBe(0);
  });

  it("用时不合法（0、负数、非整数）时被拒", async () => {
    const photoUrl = await uploadScreenshot();
    for (const durationSec of [0, -100, 120.5, "1800"]) {
      const response = await postRun(validRun(photoUrl, { durationSec }));
      expect(response.statusCode).toBe(400);
      expect(response.json().error.code).toBe("VALIDATION_ERROR");
    }
  });

  it("日期晚于今天或不是有效日期时被拒", async () => {
    const photoUrl = await uploadScreenshot();
    const today = shanghaiDateString();
    const tomorrow = shanghaiDateString(new Date(Date.now() + 24 * 3600_000));
    expect(tomorrow > today).toBe(true);

    const future = await postRun(validRun(photoUrl, { runDate: tomorrow }));
    expect(future.statusCode).toBe(400);
    expect(future.json().error.message).toContain("不能晚于今天");

    const impossible = await postRun(validRun(photoUrl, { runDate: "2027-02-30" }));
    expect(impossible.statusCode).toBe(400);

    const yesterday = shanghaiDateString(new Date(Date.now() - 24 * 3600_000));
    const past = await postRun(validRun(photoUrl, { runDate: yesterday }));
    expect(past.statusCode).toBe(201);
  });

  it("学号已建档但姓名不一致时返回 400", async () => {
    const photoUrl = await uploadScreenshot();
    await postRun(validRun(photoUrl));
    const mismatch = await postRun(validRun(photoUrl, { name: "王五" }));
    expect(mismatch.statusCode).toBe(400);
    expect(mismatch.json().error.message).toContain("姓名与学号档案不一致");
  });

  it("多条记录累计上榜，被下线的记录立即退出榜单统计", async () => {
    const photoUrl = await uploadScreenshot();
    const first = await postRun(validRun(photoUrl, { distanceKm: 3, durationSec: 1080 }));
    const second = await postRun(validRun(photoUrl, { distanceKm: 7.5, durationSec: 2250 }));
    expect(first.statusCode).toBe(201);
    expect(second.statusCode).toBe(201);

    let board = app!.db.prepare("SELECT * FROM v_leaderboard WHERE student_id = ?").get("20240001") as {
      total_km: number;
      run_count: number;
      best_pace_sec_per_km: number;
    };
    expect(board).toMatchObject({ total_km: 10.5, run_count: 2, best_pace_sec_per_km: 300 });

    app!.db.prepare("UPDATE runs SET status = 'removed' WHERE id = ?").run(first.json().data.id);
    board = app!.db.prepare("SELECT * FROM v_leaderboard WHERE student_id = ?").get("20240001") as {
      total_km: number;
      run_count: number;
      best_pace_sec_per_km: number;
    };
    expect(board).toMatchObject({ total_km: 7.5, run_count: 1, best_pace_sec_per_km: 300 });

    app!.db.prepare("UPDATE runs SET status = 'removed' WHERE id = ?").run(second.json().data.id);
    const afterRemoval = app!.db.prepare("SELECT * FROM v_leaderboard WHERE student_id = ?").get("20240001");
    expect(afterRemoval).toBeUndefined();
  });
});
