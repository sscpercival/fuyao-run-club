import { useState } from "react";
import SiteLayout from "./SiteLayout";
import {
  activityStatusClasses,
  activityStatusLabels,
  formatActivityDate,
  formatDistance,
  useActivities,
  type ActivityFilter,
} from "./activities";

const filters: { value: ActivityFilter; label: string }[] = [
  { value: "all", label: "全部" },
  { value: "open", label: "报名中" },
  { value: "ongoing", label: "进行中" },
  { value: "finished", label: "已结束" },
];

export default function ActivitiesPage() {
  const [filter, setFilter] = useState<ActivityFilter>("all");
  const { data, error, loading, reload } = useActivities(filter);

  return (
    <SiteLayout>
      <section className="mx-auto max-w-[1080px] px-5 py-10 md:px-6 md:py-14">
        <div className="flex flex-col gap-5 border-b border-gold/30 pb-7 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs tracking-[0.24em] text-cinnabar">RUN TOGETHER</p>
            <h1 className="mt-3 font-serif text-3xl tracking-[0.12em] sm:text-4xl">近期活动</h1>
            <p className="mt-4 max-w-xl text-sm leading-7 text-muted">选一场合适的约跑，在校园与河畔之间，找到同频的伙伴。</p>
          </div>
          <p className="text-sm text-muted">{data ? `共 ${data.total} 场活动` : "活动加载中"}</p>
        </div>

        <div className="mt-7 flex flex-wrap gap-2" aria-label="按活动状态筛选">
          {filters.map((item) => (
            <button
              key={item.value}
              type="button"
              aria-pressed={filter === item.value}
              onClick={() => setFilter(item.value)}
              className={`min-h-11 border px-5 text-sm transition-colors ${
                filter === item.value
                  ? "border-ink bg-ink text-paper"
                  : "border-gold/40 bg-paper text-muted hover:border-cinnabar hover:text-cinnabar"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {error ? (
          <div className="mt-10 border border-cinnabar/30 bg-cinnabar/5 p-6 text-sm">
            <p className="text-cinnabar">{error}</p>
            <button type="button" onClick={reload} className="mt-4 min-h-11 border border-cinnabar/40 px-5 text-cinnabar hover:bg-cinnabar/10">重新加载</button>
          </div>
        ) : loading && !data ? (
          <p className="mt-12 text-sm text-muted" role="status">正在整理活动日程…</p>
        ) : data && data.items.length === 0 ? (
          <div className="mt-10 border border-dashed border-gold/50 p-10 text-center">
            <p className="font-serif text-xl">暂时没有符合条件的活动</p>
            <p className="mt-3 text-sm text-muted">换个筛选看看，或稍后再来。</p>
          </div>
        ) : (
          <div className="mt-8 grid gap-5 md:grid-cols-2">
            {data?.items.map((activity) => (
              <article key={activity.id} className="group flex flex-col border border-gold/40 bg-paper p-6 transition-colors hover:border-cinnabar/60">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xs tracking-[0.12em] text-muted">{formatActivityDate(activity.startAt)}</p>
                    <h2 className="mt-3 font-serif text-2xl leading-snug tracking-wide">
                      <a href={`/activities/${activity.id}`} className="transition-colors group-hover:text-cinnabar">{activity.title}</a>
                    </h2>
                  </div>
                  <span className={`shrink-0 border px-3 py-1 text-xs ${activityStatusClasses[activity.status]}`}>{activityStatusLabels[activity.status]}</span>
                </div>

                <p className="mt-4 line-clamp-2 min-h-12 text-sm leading-6 text-muted">{activity.description || "一场与风同行的校园约跑。"}</p>

                <dl className="mt-6 grid grid-cols-2 gap-x-4 gap-y-4 border-t border-gold/25 pt-5 text-sm">
                  <div>
                    <dt className="text-xs text-muted">集合点</dt>
                    <dd className="mt-1 leading-6">{activity.location}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">路线距离</dt>
                    <dd className="mt-1">{formatDistance(activity.distanceKm)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">人数上限</dt>
                    <dd className="mt-1">{activity.capacity} 人</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">剩余名额</dt>
                    <dd className={`mt-1 ${activity.remainingSpots === 0 ? "text-cinnabar" : "text-ink"}`}>
                      {activity.status === "finished" ? "活动已结束" : activity.remainingSpots === 0 ? "已满员" : `${activity.remainingSpots} 人`}
                    </dd>
                  </div>
                </dl>

                <a href={`/activities/${activity.id}`} className="mt-6 inline-flex min-h-11 items-center justify-center border border-ink px-5 text-sm text-ink transition-colors hover:bg-ink hover:text-paper">
                  查看详情
                </a>
              </article>
            ))}
          </div>
        )}
      </section>
    </SiteLayout>
  );
}
