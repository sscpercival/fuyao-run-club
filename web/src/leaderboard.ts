export type LeaderboardPeriod = "week" | "month" | "all";

export interface LeaderboardItem {
  rank: number;
  studentId: string;
  name: string;
  totalKm: number;
  runCount: number;
  checkinCount: number;
  bestPaceSecPerKm: number;
}

export interface LeaderboardData {
  period: LeaderboardPeriod;
  startDate: string | null;
  endDate: string | null;
  items: LeaderboardItem[];
}

export const leaderboardPeriods: { value: LeaderboardPeriod; label: string; hint: string }[] = [
  { value: "week", label: "周榜", hint: "本周一至周日累计里程" },
  { value: "month", label: "月榜", hint: "本自然月累计里程" },
  { value: "all", label: "总榜", hint: "全部已发布里程累计" },
];

/** 里程数值展示：去掉多余小数位，如 8 → 8、8.5 → 8.5、10.25 → 10.25。 */
export function formatKm(value: number): string {
  if (!Number.isFinite(value)) return "0";
  return String(Number(value.toFixed(2)));
}

export async function fetchLeaderboard(
  period: LeaderboardPeriod,
  limit = 50,
  signal?: AbortSignal,
): Promise<LeaderboardData> {
  let response: Response;
  try {
    response = await fetch(`/api/leaderboard?period=${period}&limit=${limit}`, { signal });
  } catch (reason) {
    if (reason instanceof DOMException && reason.name === "AbortError") throw reason;
    throw new Error("网络异常，请检查连接后重试");
  }
  const body = (await response.json().catch(() => null)) as
    | { ok?: boolean; data?: LeaderboardData; error?: { message?: string } }
    | null;
  if (!response.ok || !body?.ok || !body.data) {
    throw new Error(body?.error?.message || "排行榜加载失败，请稍后再试");
  }
  return body.data;
}

/** 个人档案链接（榜单点击姓名 → /me）。 */
export function profileHref(studentId: string): string {
  return `/me?studentId=${encodeURIComponent(studentId)}`;
}
