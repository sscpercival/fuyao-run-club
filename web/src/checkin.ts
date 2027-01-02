export type UploadPurpose = "checkin" | "run" | "photo";

export interface UploadedImage {
  url: string;
  thumbUrl: string;
  purpose: UploadPurpose;
  width: number;
  height: number;
  thumbWidth: number;
  thumbHeight: number;
  bytes: number;
  thumbBytes: number;
}

export interface CheckinInput {
  studentId: string;
  name: string;
  photoUrl: string;
  activityId?: number | null;
  note?: string;
}

export interface CheckinResult {
  id: number;
  studentId: string;
  name: string;
  activityId: number | null;
  photoUrl: string;
  note: string;
  checkinDate: string;
  createdAt: string;
}

export interface RunInput {
  studentId: string;
  name: string;
  distanceKm: number;
  durationSec: number;
  runDate: string;
  photoUrl: string;
  activityId?: number | null;
  cadenceSpm?: number | null;
  heartRateBpm?: number | null;
  caloriesKcal?: number | null;
  note?: string;
}

export interface RunResult {
  id: number;
  studentId: string;
  name: string;
  activityId: number | null;
  distanceKm: number;
  durationSec: number;
  paceSecPerKm: number;
  runDate: string;
  photoUrl: string;
  cadenceSpm: number | null;
  heartRateBpm: number | null;
  caloriesKcal: number | null;
  note: string;
  status: "published";
  verifyState: "unverified";
  createdAt: string;
}

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const ACCEPTED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

/** 提交前的本地图片校验，规则与 04-api.md 保持一致。 */
export function validateImageFile(file: { type: string; size: number }): string | null {
  if (!(ACCEPTED_IMAGE_TYPES as readonly string[]).includes(file.type)) {
    return "仅支持 JPG、PNG 或 WebP 图片";
  }
  if (file.size <= 0) return "图片文件为空，请重新选择";
  if (file.size > MAX_IMAGE_BYTES) return "图片不能超过 5MB，请压缩或重新截图后再试";
  return null;
}

/** 按北京时间（UTC+8）返回今天的 YYYY-MM-DD。 */
export function todayInShanghai(now = new Date()): string {
  return new Date(now.getTime() + 8 * 3_600_000).toISOString().slice(0, 10);
}

/** 将「分」「秒」输入解析为总秒数；非法或为 0 时返回 null。 */
export function parseDuration(minutesInput: string, secondsInput: string): number | null {
  const minutesText = minutesInput.trim() === "" ? "0" : minutesInput.trim();
  const secondsText = secondsInput.trim() === "" ? "0" : secondsInput.trim();
  if (!/^\d+$/.test(minutesText) || !/^\d+$/.test(secondsText)) return null;
  const minutes = Number(minutesText);
  const seconds = Number(secondsText);
  if (seconds > 59) return null;
  const total = minutes * 60 + seconds;
  return total > 0 ? total : null;
}

/** 解析必填的正数输入；空白、非数字或 ≤ 0 返回 null。 */
export function parsePositiveNumber(value: string): number | null {
  const trimmed = value.trim();
  if (trimmed === "") return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

/** 解析选填数字：空白返回 null，非法文本返回 "invalid"。 */
export function parseOptionalNumber(value: string): number | null | "invalid" {
  const trimmed = value.trim();
  if (trimmed === "") return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : "invalid";
}

/** 配速格式化为 5'43"；数值非法时返回 --。 */
export function formatPace(secPerKm: number): string {
  if (!Number.isFinite(secPerKm) || secPerKm <= 0) return "--";
  const total = Math.round(secPerKm);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}'${String(seconds).padStart(2, "0")}"`;
}

/** 用时格式化为「32分15秒」。 */
export function formatDuration(durationSec: number): string {
  const total = Math.max(0, Math.round(durationSec));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  if (minutes === 0) return `${seconds}秒`;
  return `${minutes}分${String(seconds).padStart(2, "0")}秒`;
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, init);
  } catch {
    throw new Error("网络异常，请检查连接后重试");
  }
  let body: { ok?: boolean; data?: T; error?: { message?: string } } | null = null;
  try {
    body = (await response.json()) as { ok?: boolean; data?: T; error?: { message?: string } };
  } catch {
    body = null;
  }
  if (!response.ok || !body?.ok || body.data === undefined) {
    throw new Error(body?.error?.message || "请求未能完成，请稍后再试");
  }
  return body.data;
}

export async function uploadImage(file: File, purpose: UploadPurpose): Promise<UploadedImage> {
  const validation = validateImageFile(file);
  if (validation) throw new Error(validation);
  const form = new FormData();
  form.append("purpose", purpose);
  form.append("file", file);
  return requestJson<UploadedImage>("/api/uploads", { method: "POST", body: form });
}

export function submitCheckin(input: CheckinInput): Promise<CheckinResult> {
  return requestJson<CheckinResult>("/api/checkins", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
}

export function submitRun(input: RunInput): Promise<RunResult> {
  return requestJson<RunResult>("/api/runs", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
}
