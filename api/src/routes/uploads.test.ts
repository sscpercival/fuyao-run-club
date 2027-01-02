import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { FastifyInstance } from "fastify";
import sharp from "sharp";
import { MAX_UPLOAD_BYTES } from "../uploads/index.js";
import { buildApp } from "../app.js";

const BOUNDARY = "----FuyaoTestBoundary7MA4YWxkTrZu0gW";
const EXIF_MARKER = "FuyaoGPSLeakLatitude27.55";

let app: FastifyInstance | undefined;
let uploadDir: string;

function buildMultipart(
  fields: Record<string, string>,
  file: { filename: string; contentType: string; data: Buffer; field?: string },
): { payload: Buffer; headers: Record<string, string> } {
  const chunks: Buffer[] = [];
  for (const [name, value] of Object.entries(fields)) {
    chunks.push(Buffer.from(`--${BOUNDARY}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`));
  }
  chunks.push(
    Buffer.from(
      `--${BOUNDARY}\r\nContent-Disposition: form-data; name="${file.field ?? "file"}"; filename="${file.filename}"\r\nContent-Type: ${file.contentType}\r\n\r\n`,
    ),
  );
  chunks.push(file.data);
  chunks.push(Buffer.from(`\r\n--${BOUNDARY}--\r\n`));
  return {
    payload: Buffer.concat(chunks),
    headers: { "content-type": `multipart/form-data; boundary=${BOUNDARY}` },
  };
}

async function createJpeg(width: number, height: number): Promise<Buffer> {
  return sharp({ create: { width, height, channels: 3, background: { r: 30, g: 60, b: 90 } } })
    .jpeg({ quality: 90 })
    .toBuffer();
}

/** 在 SOI 之后插入一段伪造的 APP1/EXIF 段，用于验证服务端会剥离元数据。 */
function injectExifSegment(jpeg: Buffer): Buffer {
  const payload = Buffer.concat([Buffer.from("Exif\0\0", "binary"), Buffer.from(EXIF_MARKER, "ascii")]);
  const length = payload.length + 2;
  const segment = Buffer.concat([Buffer.from([0xff, 0xe1, length >> 8, length & 0xff]), payload]);
  return Buffer.concat([jpeg.subarray(0, 2), segment, jpeg.subarray(2)]);
}

async function upload(
  data: Buffer,
  options: { filename?: string; contentType?: string; fields?: Record<string, string> } = {},
) {
  const { payload, headers } = buildMultipart(options.fields ?? {}, {
    filename: options.filename ?? "photo.jpg",
    contentType: options.contentType ?? "image/jpeg",
    data,
  });
  return app!.inject({ method: "POST", url: "/api/uploads", payload, headers });
}

beforeEach(async () => {
  uploadDir = mkdtempSync(join(tmpdir(), "fuyao-upload-test-"));
  app = await buildApp({ databasePath: ":memory:", uploadDir });
});

afterEach(async () => {
  await app?.close();
  app = undefined;
  rmSync(uploadDir, { recursive: true, force: true });
});

describe("POST /api/uploads", () => {
  it("压缩图片、生成缩略图、剥离 EXIF/GPS，并返回可访问 URL", async () => {
    const original = injectExifSegment(await createJpeg(2400, 1600));
    expect(original.includes(Buffer.from(EXIF_MARKER))).toBe(true);

    const response = await upload(original, { fields: { purpose: "run" } });
    expect(response.statusCode).toBe(201);
    const body = response.json();
    expect(body.ok).toBe(true);
    expect(body.data.purpose).toBe("run");
    expect(body.data.url).toMatch(/^\/api\/uploads\/[0-9a-f-]{36}\.webp$/);
    expect(body.data.thumbUrl).toMatch(/^\/api\/uploads\/[0-9a-f-]{36}_thumb\.webp$/);
    expect(body.data.width).toBe(1600);
    expect(body.data.height).toBe(1067);
    expect(body.data.thumbWidth).toBe(480);
    expect(body.data.thumbHeight).toBe(320);
    expect(body.data.bytes).toBeLessThanOrEqual(MAX_UPLOAD_BYTES);

    const files = readdirSync(uploadDir);
    expect(files).toHaveLength(2);
    for (const file of files) {
      const stored = readFileSync(join(uploadDir, file));
      expect(stored.subarray(0, 4).toString("ascii")).toBe("RIFF");
      expect(stored.subarray(8, 12).toString("ascii")).toBe("WEBP");
      expect(stored.includes(Buffer.from(EXIF_MARKER))).toBe(false);
      expect(stored.includes(Buffer.from("Exif"))).toBe(false);
    }

    const served = await app!.inject({ method: "GET", url: body.data.url });
    expect(served.statusCode).toBe(200);
    expect(served.headers["content-type"]).toContain("image/webp");
    expect(served.rawPayload.subarray(0, 4).toString("ascii")).toBe("RIFF");

    const thumbnail = await app!.inject({ method: "GET", url: body.data.thumbUrl });
    expect(thumbnail.statusCode).toBe(200);
  });

  it("拒绝不支持的图片类型，返回 415 UNSUPPORTED_FILE_TYPE", async () => {
    const response = await upload(Buffer.from("plain text"), { filename: "note.txt", contentType: "text/plain" });
    expect(response.statusCode).toBe(415);
    expect(response.json().error.code).toBe("UNSUPPORTED_FILE_TYPE");
    expect(readdirSync(uploadDir)).toHaveLength(0);
  });

  it("伪造 Content-Type 的非图片内容同样返回 415", async () => {
    const response = await upload(Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'></svg>"), {
      filename: "fake.png",
      contentType: "image/png",
    });
    expect(response.statusCode).toBe(415);
    expect(response.json().error.code).toBe("UNSUPPORTED_FILE_TYPE");
  });

  it("超过 5MB 的图片返回 413 FILE_TOO_LARGE", async () => {
    const oversized = Buffer.concat([await createJpeg(16, 16), Buffer.alloc(MAX_UPLOAD_BYTES + 1024)]);
    const response = await upload(oversized);
    expect(response.statusCode).toBe(413);
    expect(response.json().error.code).toBe("FILE_TOO_LARGE");
    expect(readdirSync(uploadDir)).toHaveLength(0);
  });

  it("缺少 file 字段或 purpose 非法时返回 400", async () => {
    const noFile = buildMultipart({ purpose: "run" }, { filename: "empty.bin", contentType: "image/jpeg", data: Buffer.alloc(0), field: "other" });
    const missing = await app!.inject({ method: "POST", url: "/api/uploads", payload: noFile.payload, headers: noFile.headers });
    expect(missing.statusCode).toBe(400);
    expect(missing.json().error.code).toBe("VALIDATION_ERROR");

    const onlyFields = Buffer.from(
      `--${BOUNDARY}\r\nContent-Disposition: form-data; name="purpose"\r\n\r\nrun\r\n--${BOUNDARY}--\r\n`,
    );
    const empty = await app!.inject({
      method: "POST",
      url: "/api/uploads",
      payload: onlyFields,
      headers: { "content-type": `multipart/form-data; boundary=${BOUNDARY}` },
    });
    expect(empty.statusCode).toBe(400);
    expect(empty.json().error.code).toBe("VALIDATION_ERROR");

    const badPurpose = await upload(await createJpeg(32, 32), { fields: { purpose: "avatar" } });
    expect(badPurpose.statusCode).toBe(400);
    expect(badPurpose.json().error.code).toBe("VALIDATION_ERROR");
  });

  it("非法文件名不会被读取", async () => {
    for (const name of ["../secret.txt", "not-a-uuid.webp", "abc.jpg"]) {
      const response = await app!.inject({ method: "GET", url: `/api/uploads/${encodeURIComponent(name)}` });
      expect(response.statusCode).toBe(404);
    }
  });
});
