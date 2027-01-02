import { useEffect, useState } from "react";
import SiteLayout from "./SiteLayout";
import { formatPace } from "./checkin";
import {
  fetchLeaderboard,
  formatKm,
  leaderboardPeriods,
  profileHref,
  type LeaderboardData,
  type LeaderboardItem,
  type LeaderboardPeriod,
} from "./leaderboard";

function PodiumCard({ item }: { item: LeaderboardItem }) {
  const isChampion = item.rank === 1;
  const orderClass = isChampion ? "sm:order-2 sm:py-7" : item.rank === 2 ? "sm:order-1" : "sm:order-3";
  const frameClass = isChampion ? "border-2 border-gold bg-gold/5" : "border-gold/50";
  return (
    <article className={`flex min-w-0 flex-col border bg-paper p-5 ${frameClass} ${orderClass}`}>
      <div className="flex items-center justify-between gap-3">
        <span
          className={`inline-flex min-h-9 min-w-9 items-center justify-center border px-2 font-serif text-lg ${
            isChampion ? "border-cinnabar bg-cinnabar text-paper" : "border-gold/60 text-cinnabar"
          }`}
          aria-label={`第 ${item.rank} 名`}
        >
          {item.rank}
        </span>
        <span className="text-xs tracking-[0.2em] text-muted">{isChampion ? "榜首 · 大鹏" : item.rank === 2 ? "第二名" : "第三名"}</span>
      </div>
      <a
        href={profileHref(item.studentId)}
        className="mt-5 break-words font-serif text-2xl tracking-wide transition-colors hover:text-cinnabar"
      >
        {item.name}
      </a>
      <p className="mt-3 font-mono text-3xl text-ink">
        {formatKm(item.totalKm)}
        <span className="ml-1 text-sm text-muted">公里</span>
      </p>
      <dl className="mt-5 grid grid-cols-2 gap-3 border-t border-gold/30 pt-4 text-xs">
        <div>
          <dt className="text-muted">打卡次数</dt>
          <dd className="mt-1 text-sm text-ink">{item.checkinCount} 次</dd>
        </div>
        <div>
          <dt className="text-muted">最快配速</dt>
          <dd className="mt-1 text-sm text-ink">{formatPace(item.bestPaceSecPerKm)}/km</dd>
        </div>
      </dl>
    </article>
  );
}

export default function LeaderboardPage() {
  const [period, setPeriod] = useState<LeaderboardPeriod>("all");
  const [data, setData] = useState<LeaderboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    fetchLeaderboard(period, 50, controller.signal)
      .then((result) => setData(result))
      .catch((reason: unknown) => {
        if (reason instanceof DOMException && reason.name === "AbortError") return;
        setError(reason instanceof Error ? reason.message : "排行榜加载失败，请稍后再试");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [period, reloadKey]);

  const activePeriod = leaderboardPeriods.find((item) => item.value === period);
  const items = data?.items ?? [];
  const podium = items.slice(0, 3);
  const rest = items.slice(3);

  return (
    <SiteLayout>
      <section className="mx-auto max-w-[1080px] px-5 py-10 md:px-6 md:py-14">
        <header className="flex flex-col gap-5 border-b border-gold/30 pb-7 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs tracking-[0.24em] text-cinnabar">LEADERBOARD</p>
            <h1 className="mt-3 font-serif text-3xl tracking-[0.12em] sm:text-4xl">里程榜</h1>
            <p className="mt-4 max-w-xl text-sm leading-7 text-muted">
              按累计跑步里程排序，提交里程即刻上榜；被核验下线或标记移除的记录会自动退出统计。
            </p>
          </div>
          <p className="text-sm text-muted">{data ? `共 ${items.length} 人上榜` : "榜单加载中"}</p>
        </header>

        <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-2" role="group" aria-label="切换榜单周期">
            {leaderboardPeriods.map((item) => (
              <button
                key={item.value}
                type="button"
                aria-pressed={period === item.value}
                onClick={() => setPeriod(item.value)}
                className={`min-h-11 border px-5 text-sm transition-colors ${
                  period === item.value
                    ? "border-ink bg-ink text-paper"
                    : "border-gold/40 bg-paper text-muted hover:border-cinnabar hover:text-cinnabar"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
          <p className="text-xs leading-5 text-muted">
            {data && data.startDate && data.endDate
              ? `统计区间：${data.startDate} 至 ${data.endDate}（北京时间）· ${activePeriod?.hint}`
              : "统计口径：全部未下线里程按学号与姓名聚合"}
          </p>
        </div>

        {error ? (
          <div className="mt-10 border border-cinnabar/30 bg-cinnabar/5 p-6 text-sm">
            <p className="text-cinnabar">{error}</p>
            <button
              type="button"
              onClick={() => setReloadKey((value) => value + 1)}
              className="mt-4 min-h-11 border border-cinnabar/40 px-5 text-cinnabar hover:bg-cinnabar/10"
            >
              重新加载
            </button>
          </div>
        ) : loading && !data ? (
          <p className="mt-12 text-sm text-muted" role="status">正在计算榜单…</p>
        ) : items.length === 0 ? (
          <div className="mt-10 border border-dashed border-gold/50 p-10 text-center">
            <p className="font-serif text-xl">这一榜还没有人上榜</p>
            <p className="mt-3 text-sm text-muted">提交一条跑步里程后，名字会立即出现在这里。</p>
            <a
              href="/checkin"
              className="mt-5 inline-flex min-h-11 items-center justify-center border border-ink px-6 text-sm transition-colors hover:bg-ink hover:text-paper"
            >
              去提交里程
            </a>
          </div>
        ) : (
          <>
            {data?.period !== period && loading && (
              <p className="mt-6 text-xs text-muted" role="status">正在切换榜单…</p>
            )}
            <div className={`mt-8 grid gap-4 sm:grid-cols-3 ${loading ? "opacity-60" : ""}`} aria-label="前三名领奖台">
              {podium.map((item) => (
                <PodiumCard key={item.studentId} item={item} />
              ))}
            </div>

            {rest.length > 0 ? (
              <div className="mt-10">
                <div className="flex items-baseline gap-4">
                  <h2 className="font-serif text-2xl tracking-[0.1em]">完整榜单</h2>
                  <span className="h-px flex-1 bg-gold/40" aria-hidden="true" />
                </div>
                <div className="mt-5 w-full">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-gold/50 text-xs text-muted">
                        <th scope="col" className="w-14 py-3 pr-2 font-normal">排名</th>
                        <th scope="col" className="py-3 pr-2 font-normal">姓名</th>
                        <th scope="col" className="py-3 pr-2 text-right font-normal">累计里程</th>
                        <th scope="col" className="py-3 pr-2 text-right font-normal">打卡次数</th>
                        <th scope="col" className="hidden py-3 text-right font-normal sm:table-cell">最快配速</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rest.map((item) => (
                        <tr key={item.studentId} className="border-b border-gold/25 align-middle">
                          <td className="py-3.5 pr-2 font-mono text-muted">{item.rank}</td>
                          <td className="min-w-0 break-words py-3.5 pr-2">
                            <a href={profileHref(item.studentId)} className="text-ink transition-colors hover:text-cinnabar">
                              {item.name}
                            </a>
                            <span className="mt-1 block text-xs text-muted sm:hidden">
                              最快配速 {formatPace(item.bestPaceSecPerKm)}/km
                            </span>
                          </td>
                          <td className="py-3.5 pr-2 text-right font-mono">{formatKm(item.totalKm)} km</td>
                          <td className="py-3.5 pr-2 text-right">{item.checkinCount} 次</td>
                          <td className="hidden py-3.5 text-right font-mono sm:table-cell">{formatPace(item.bestPaceSecPerKm)}/km</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <p className="mt-8 text-sm text-muted">当前榜单仅以上前三名，提交里程即可挑战领奖台。</p>
            )}

            <p className="mt-8 border-t border-gold/25 pt-5 text-xs leading-6 text-muted">
              榜单仅展示前 50 名，并列累计里程共享同一名次；点击姓名可查看个人档案与核验状态。数据统计口径与数据库视图 v_leaderboard 一致。
            </p>
          </>
        )}
      </section>
    </SiteLayout>
  );
}
