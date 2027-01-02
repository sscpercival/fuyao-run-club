import type { FastifyPluginAsync, FastifyRequest } from "fastify";
import multipart from "@fastify/multipart";
import { readFile } from "node:fs/promises";
import {
  ALLOWED_IMAGE_TYPES,
  MAX_UPLOAD_BYTES,
  UploadError,
  detectImageMime,
  resolveStoredImagePath,
  storeImage,
  uploadPurposeSchema,
} from "../uploads/index.js";

interface UploadRoutesOptions {
  uploadDir: string;
}

const UPLOAD_WINDOW_MS = 60_000;
const UPLOAD_LIMIT = 10;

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

function isFileTooLarge(error: unknown): boolean {
  const candidate = error as { code?: unknown; statusCode?: unknown } | null;
  return candidate?.code === "FST_REQ_FILE_TOO_LARGE" || candidate?.statusCode === 413;
}

function readPurpose(fields: unknown): { ok: true; purpose: "checkin" | "run" | "photo" } | { ok: false } {
  const container = fields as Record<string, { value?: unknown } | undefined> | undefined;
  const value = container?.purpose?.value;
  if (value === undefined || value === "") {
    return { ok: true, purpose: "photo" };
  }
  const parsed = uploadPurposeSchema.safeParse(typeof value === "string" ? value : undefined);
  return parsed.success ? { ok: true, purpose: parsed.data } : { ok: false };
}

export const uploadRoutes: FastifyPluginAsync<UploadRoutesOptions> = async (app, options) => {
  const uploadDir = options.uploadDir;
  await app.register(multipart, {
    limits: {
      fileSize: MAX_UPLOAD_BYTES,
      files: 1,
      fields: 5,
      parts: 10,
      fieldSize: 2_048,
    },
  });

  const uploadAttempts = new Map<string, number[]>();

  function allowUpload(request: FastifyRequest): boolean {
    const now = Date.now();
    const recent = (uploadAttempts.get(request.ip) ?? []).filter((timestamp) => now - timestamp < UPLOAD_WINDOW_MS);
    if (recent.length >= UPLOAD_LIMIT) {
      uploadAttempts.set(request.ip, recent);
      return false;
    }
    recent.push(now);
    uploadAttempts.set(request.ip, recent);
    return true;
  }

  app.post("/api/uploads", async (request, reply) => {
    if (!allowUpload(request)) {
      return reply.header("Retry-After", "60").code(429).send({
        ok: false,
        error: { code: "TOO_MANY_REQUESTS", message: "上传过于频繁，请稍后再试" },
      });
    }

    if (!request.isMultipart()) {
      return reply.code(400).send(validationError("请使用 multipart/form-data 上传图片"));
    }

    let part: Awaited<ReturnType<typeof request.file>>;
    try {
      part = await request.file();
    } catch (error) {
      if (isFileTooLarge(error)) {
        return reply.code(413).send({ ok: false, error: { code: "FILE_TOO_LARGE", message: "图片不能超过 5MB" } });
      }
      throw error;
    }
    if (!part) {
      return reply.code(400).send(validationError("请选择要上传的图片（字段名 file）"));
    }
    if (part.fieldname !== "file") {
      part.file.resume();
      return reply.code(400).send(validationError("图片字段名必须为 file"));
    }

    const purpose = readPurpose(part.fields);
    if (!purpose.ok) {
      part.file.resume();
      return reply.code(400).send(validationError("purpose 只能是 checkin、run 或 photo"));
    }

    const declaredType = part.mimetype;
    if (!(ALLOWED_IMAGE_TYPES as readonly string[]).includes(declaredType)) {
      part.file.resume();
      return reply.code(415).send({
        ok: false,
        error: { code: "UNSUPPORTED_FILE_TYPE", message: "仅支持 JPG、PNG 或 WebP 图片" },
      });
    }

    let buffer: Buffer;
    try {
      buffer = await part.toBuffer();
    } catch (error) {
      if (isFileTooLarge(error)) {
        return reply.code(413).send({ ok: false, error: { code: "FILE_TOO_LARGE", message: "图片不能超过 5MB" } });
      }
      throw error;
    }
    if (part.file.truncated) {
      return reply.code(413).send({ ok: false, error: { code: "FILE_TOO_LARGE", message: "图片不能超过 5MB" } });
    }

    const sniffedType = detectImageMime(buffer);
    if (!sniffedType) {
      return reply.code(415).send({
        ok: false,
        error: { code: "UNSUPPORTED_FILE_TYPE", message: "文件内容不是受支持的图片格式" },
      });
    }

    try {
      const stored = await storeImage(uploadDir, buffer);
      return reply.code(201).send({
        ok: true,
        data: {
          url: stored.url,
          thumbUrl: stored.thumbUrl,
          purpose: purpose.purpose,
          width: stored.width,
          height: stored.height,
          thumbWidth: stored.thumbWidth,
          thumbHeight: stored.thumbHeight,
          bytes: stored.bytes,
          thumbBytes: stored.thumbBytes,
        },
      });
    } catch (error) {
      if (error instanceof UploadError) {
        return reply.code(error.statusCode).send({ ok: false, error: { code: error.code, message: error.message } });
      }
      throw error;
    }
  });

  app.get("/api/uploads/:filename", async (request, reply) => {
    const { filename } = (request.params ?? {}) as { filename?: string };
    const filePath = filename ? resolveStoredImagePath(uploadDir, filename) : null;
    if (!filePath) {
      return reply.code(404).send({ ok: false, error: { code: "NOT_FOUND", message: "图片不存在" } });
    }
    try {
      const data = await readFile(filePath);
      return reply
        .header("Content-Type", "image/webp")
        .header("Cache-Control", "public, max-age=31536000, immutable")
        .header("X-Content-Type-Options", "nosniff")
        .send(data);
    } catch {
      return reply.code(404).send({ ok: false, error: { code: "NOT_FOUND", message: "图片不存在" } });
    }
  });
};
