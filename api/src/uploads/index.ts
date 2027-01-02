import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import sharp, { type OutputInfo } from "sharp";
import { z } from "zod";

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
export const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const UPLOAD_URL_PREFIX = "/api/uploads/";

const MAIN_MAX_EDGE = 1600;
const THUMB_MAX_EDGE = 480;
const MAIN_QUALITY = 80;
const THUMB_QUALITY = 70;

const UUID_PATTERN = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const STORED_NAME_PATTERN = new RegExp(`^${UUID_PATTERN}(?:_thumb)?\\.webp$`);
const PHOTO_URL_PATTERN = new RegExp(`^/api/uploads/${UUID_PATTERN}\\.webp$`);

export const uploadPurposeSchema = z.enum(["checkin", "run", "photo"]);

/** 提交打卡 / 里程时只接受本服务上传管道产出的图片 URL，拒绝外链。 */
export const uploadedPhotoUrlSchema = z
  .string()
  .trim()
  .regex(PHOTO_URL_PATTERN, "请先上传凭证图片");

export function isStoredImageName(name: string): boolean {
  return STORED_NAME_PATTERN.test(name);
}

export class UploadError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export type DetectedImageMime = (typeof ALLOWED_IMAGE_TYPES)[number];

/** 通过文件头字节判断真实图片类型，不依赖客户端声明的 MIME。 */
export function detectImageMime(buffer: Buffer): DetectedImageMime | null {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return "image/png";
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "image/webp";
  }
  return null;
}

export interface StoredImage {
  url: string;
  thumbUrl: string;
  filename: string;
  thumbFilename: string;
  width: number;
  height: number;
  thumbWidth: number;
  thumbHeight: number;
  bytes: number;
  thumbBytes: number;
}

/**
 * 压缩、限边、生成缩略图并统一转存 WebP。
 * sharp 默认不保留任何输入元数据，且 rotate() 会按方向标记摆正后丢弃 EXIF/GPS。
 */
export async function storeImage(uploadDir: string, buffer: Buffer): Promise<StoredImage> {
  const source = sharp(buffer, { failOn: "error" }).rotate();
  let main: { data: Buffer; info: OutputInfo };
  let thumb: { data: Buffer; info: OutputInfo };
  try {
    main = await source
      .clone()
      .resize({ width: MAIN_MAX_EDGE, height: MAIN_MAX_EDGE, fit: "inside", withoutEnlargement: true })
      .webp({ quality: MAIN_QUALITY })
      .toBuffer({ resolveWithObject: true });
    thumb = await source
      .clone()
      .resize({ width: THUMB_MAX_EDGE, height: THUMB_MAX_EDGE, fit: "inside", withoutEnlargement: true })
      .webp({ quality: THUMB_QUALITY })
      .toBuffer({ resolveWithObject: true });
  } catch {
    throw new UploadError(415, "UNSUPPORTED_FILE_TYPE", "无法识别的图片文件，请上传 JPG、PNG 或 WebP");
  }

  await mkdir(uploadDir, { recursive: true });
  const id = randomUUID();
  const filename = `${id}.webp`;
  const thumbFilename = `${id}_thumb.webp`;
  await writeFile(join(uploadDir, filename), main.data);
  await writeFile(join(uploadDir, thumbFilename), thumb.data);

  return {
    url: `${UPLOAD_URL_PREFIX}${filename}`,
    thumbUrl: `${UPLOAD_URL_PREFIX}${thumbFilename}`,
    filename,
    thumbFilename,
    width: main.info.width,
    height: main.info.height,
    thumbWidth: thumb.info.width,
    thumbHeight: thumb.info.height,
    bytes: main.data.byteLength,
    thumbBytes: thumb.data.byteLength,
  };
}

export function resolveStoredImagePath(uploadDir: string, filename: string): string | null {
  if (!isStoredImageName(filename)) return null;
  return join(uploadDir, filename);
}
