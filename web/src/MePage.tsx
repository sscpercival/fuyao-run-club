import { useEffect, useRef, useState, type FormEvent } from "react";
import SiteLayout from "./SiteLayout";
import ThemeAdmin from "./ThemeAdmin";
import {
  activityStatusClasses,
  activityStatusLabels,
  formatFullActivityDate,
  readRememberedIdentity,
  rememberIdentity,
} from "./activities";
import { formatDuration, formatPace } from "./checkin";
import { formatKm } from "./leaderboard";
import {
  fetchMemberProfile,
  parseStudentIdQuery,
  thumbnailUrl,
  verifyStateClasses,
  verifyStateLabels,
  type MemberProfile,
  type MemberProfileRun,
} from "./me";

type QueryState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "success"; profile: MemberProfile };

function runExtras(run: MemberProfileRun): string {
  const parts: string[] = [];
  if (run.cadenceSpm !== null) parts.push(`步频 ${run.cadenceSpm} 步/分`);
  if (run.heartRateBpm !== null) parts.push(`心率 ${run.heartRateBpm} 次/分`);
  if (run.caloriesKcal !== null) parts.push(`消耗 ${formatKm(run.caloriesKcal)} 千卡`);
  return parts.join(" · ");
}

function SectionHeading({ title, count }: { title: string; count?: number }) {
  return (
    <div className="flex items-baseline gap-4">
      <h2 className="font-serif text-2xl tracking-[0.1em]">{title}</h2>
      {count !== undefined && <span className="text-xs text-muted">{count} 条</span>}
      <span className="h-px flex-1 bg-gold/40" aria-hidden="true" />
    </div>
  );
}

export default function MePage() {
  const [studentId, setStudentId] = useState(() => {
    const fromUrl = typeof window === "undefined" ? "" : parseStudentIdQuery(window.location.search);
    return fromUrl || readRememberedIdentity().studentId;
  });
  const [name, setName] = useState(() => readRememberedIdentity().name);
  const [query, setQuery] = useState<QueryState>({ status: "idle" });
  const [showThemeAdmin, setShowThemeAdmin] = useState(false);
  const autoRan = useRef(false);

  async function runQuery(targetId: string, nameForCheck: string) {
    const trimmedId = targetId.trim();
    const trimmedName = nameForCheck.trim();
    if (trimmedId.length < 4) {
      setQuery({ status: "error", message: "请填写正确的学号（至少 4 位）" });
      return;
    }
    setQuery({ status: "loading" });
    try {
      const profile = await fetchMemberProfile(trimmedId);
      if (trimmedName && profile.name !== trimmedName) {
        setQuery({ status: "error", message: "姓名与学号档案不一致，请核对后重试；为保护成员隐私，本次不展示档案。" });
        return;
      }
      const previous = readRememberedIdentity();
      rememberIdentity({
        studentId: trimmedId,
        name: trimmedName || (previous.studentId === trimmedId ? previous.name : ""),
      });
      setQuery({ status: "success", profile });
    } catch (reason: unknown) {
      setQuery({
        status: "error",
        message: reason instanceof Error ? reason.message : "档案查询失败，请稍后再试",
      });
    }
  }

  useEffect(() => {
    if (autoRan.current) return;
    autoRan.current = true;
    const fromUrl = typeof window === "undefined" ? "" : parseStudentIdQuery(window.location.search);
    if (fromUrl) {
      setStudentId(fromUrl);
      void runQuery(fromUrl, "");
    }
    // 仅在首次挂载时按 URL 参数自动查询一次
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void runQuery(studentId, name);
  }

  const profile = query.status === "success" ? query.profile : null;

  return (
    <SiteLayout>
      <section className="mx-auto max-w-[1080px] px-5 py-10 md:px-6 md:py-14">
        <header className="border-b border-gold/30 pb-7">
          <p className="text-xs tracking-[0.24em] text-cinnabar">MY ARCHIVE</p>
          <h1 className="mt-3 font-serif text-3xl tracking-[0.12em] sm:text-4xl">我的档案</h1>
          <p className="mt-4 max-w-xl text-sm leading-7 text-muted">
            输入学号查看累计里程、打卡、已报名活动与每一条里程凭证；可同时填写姓名做二次核对。档案只展示所查学号本人的记录。
          </p>
        </header>

        <form onSubmit={handleSubmit} noValidate className="mt-7 border border-gold/40 p-5 sm:p-6">
          <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end">
            <div className="min-w-0">
              <label htmlFor="me-studentId" className="text-sm">学号<span className="text-cinnabar"> *</span></label>
              <input
                id="me-studentId"
                name="studentId"
                value={studentId}
                onChange={(event) => setStudentId(event.target.value)}
                required
                minLength={4}
                maxLength={20}
                inputMode="numeric"
                autoComplete="off"
                className="mt-2 min-h-11 w-full border border-gold/45 bg-paper px-3 text-sm outline-none focus:border-cinnabar"
                placeholder="请输入学号"
              />
            </div>
            <div className="min-w-0">
              <label htmlFor="me-name" className="text-sm">姓名（选填，用于核对）</label>
              <input
                id="me-name"
                name="name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={30}
                autoComplete="name"
                className="mt-2 min-h-11 w-full border border-gold/45 bg-paper px-3 text-sm outline-none focus:border-cinnabar"
                placeholder="填写后需与档案姓名一致"
              />
            </div>
            <button
              type="submit"
              disabled={query.status === "loading"}
              className="min-h-12 w-full bg-cinnabar px-6 text-sm text-paper transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
            >
              {query.status === "loading" ? "查询中…" : "查询档案"}
            </button>
          </div>
          <p className="mt-3 text-xs leading-5 text-muted">浏览器会记住上次输入的学号，下次打开自动填入；学号是唯一身份标识。</p>
        </form>

        {query.status === "error" && (
          <div role="alert" className="mt-5 border border-cinnabar/35 bg-cinnabar/5 p-4 text-sm leading-6 text-cinnabar">
            <p>{query.message}</p>
            <div className="mt-3 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => void runQuery(studentId, name)}
                className="min-h-11 border border-cinnabar/40 px-4 text-cinnabar hover:bg-cinnabar/10"
              >
                重新查询
              </button>
              <a href="/checkin" className="inline-flex min-h-11 items-center border border-gold/45 px-4 text-muted hover:text-cinnabar">
                去打卡 / 提交里程
              </a>
            </div>
          </div>
        )}

        {query.status === "loading" && !profile && (
          <p role="status" className="mt-8 text-sm text-muted">正在读取档案…</p>
        )}

        {profile && (
          <>
            <section aria-labelledby="me-summary-title" className="mt-8 border border-gold/40 p-5 sm:p-7">
              <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-gold/25 pb-5">
                <div>
                  <p id="me-summary-title" className="font-serif text-2xl tracking-wide">{profile.name}</p>
                  <p className="mt-1 font-mono text-xs text-muted">学号 {profile.studentId}</p>
                </div>
                <span className="text-xs tracking-[0.18em] text-muted">扶摇跑团 · 成员档案</span>
              </div>
              <dl className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
                <div className="border border-gold/30 p-4">
                  <dt className="text-xs text-muted">累计里程</dt>
                  <dd className="mt-2 font-mono text-2xl">{formatKm(profile.totalKm)}<span className="ml-1 text-sm text-muted">公里</span></dd>
                </div>
                <div className="border border-gold/30 p-4">
                  <dt className="text-xs text-muted">有效里程次数</dt>
                  <dd className="mt-2 font-mono text-2xl">{profile.runCount}<span className="ml-1 text-sm text-muted">次</span></dd>
                </div>
                <div className="border border-gold/30 p-4">
                  <dt className="text-xs text-muted">拍照打卡</dt>
                  <dd className="mt-2 font-mono text-2xl">{profile.checkinCount}<span className="ml-1 text-sm text-muted">次</span></dd>
                </div>
                <div className="border border-gold/30 p-4">
                  <dt className="text-xs text-muted">最快配速</dt>
                  <dd className="mt-2 font-mono text-2xl">
                    {profile.bestPaceSecPerKm !== null ? (
                      <>{formatPace(profile.bestPaceSecPerKm)}<span className="ml-1 text-sm text-muted">/km</span></>
                    ) : (
                      <span className="text-muted">—</span>
                    )}
                  </dd>
                </div>
              </dl>
              <p className="mt-4 text-xs leading-5 text-muted">累计里程、有效次数与最快配速仅统计未下线的里程记录，与排行榜口径一致；被下线的记录仍保留在下方记录中并标明状态。</p>
            </section>

            <section aria-labelledby="me-activities-title" className="mt-10">
              <div id="me-activities-title">
                <SectionHeading title="已报名活动" count={profile.registeredActivities.length} />
              </div>
              {profile.registeredActivities.length === 0 ? (
                <div className="mt-5 border border-dashed border-gold/50 p-6 text-sm text-muted">
                  暂未报名任何活动。
                  <a href="/activities" className="ml-2 inline-flex min-h-11 items-center text-cinnabar underline-offset-4 hover:underline">查看近期活动</a>
                </div>
              ) : (
                <div className="mt-5 grid gap-4 md:grid-cols-2">
                  {profile.registeredActivities.map((activity) => (
                    <article key={activity.id} className="border border-gold/40 p-5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs text-muted">{formatFullActivityDate(activity.startAt)}</p>
                        <span className={`border px-2 py-0.5 text-xs ${activityStatusClasses[activity.status]}`}>{activityStatusLabels[activity.status]}</span>
                      </div>
                      <h3 className="mt-3 break-words font-serif text-xl tracking-wide">
                        <a href={`/activities/${activity.id}`} className="transition-colors hover:text-cinnabar">{activity.title}</a>
                      </h3>
                      <p className="mt-2 text-sm text-muted">集合点：{activity.location}</p>
                      {activity.paceGroup && <p className="mt-1 text-sm text-muted">配速组：{activity.paceGroup}</p>}
                    </article>
                  ))}
                </div>
              )}
            </section>

            <section aria-labelledby="me-runs-title" className="mt-10">
              <div id="me-runs-title">
                <SectionHeading title="里程提交记录" count={profile.runs.length} />
              </div>
              {profile.runs.length === 0 ? (
                <div className="mt-5 border border-dashed border-gold/50 p-6 text-sm text-muted">
                  还没有提交过里程记录。
                  <a href="/checkin" className="ml-2 inline-flex min-h-11 items-center text-cinnabar underline-offset-4 hover:underline">去提交里程</a>
                </div>
              ) : (
                <div className="mt-5 space-y-4">
                  {profile.runs.map((run) => {
                    const extras = runExtras(run);
                    const live = run.status === "published";
                    return (
                      <article
                        key={run.id}
                        className={`flex flex-col gap-4 border p-4 sm:flex-row sm:items-start sm:p-5 ${live ? "border-gold/40" : "border-cinnabar/40 bg-cinnabar/5"}`}
                      >
                        <a
                          href={run.photoUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="block w-24 shrink-0"
                          aria-label="查看里程凭证原图"
                        >
                          <img
                            src={thumbnailUrl(run.photoUrl)}
                            alt={`${run.runDate} 里程记录凭证截图`}
                            loading="lazy"
                            className="h-24 w-24 border border-gold/40 object-cover"
                          />
                        </a>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                            <span className="font-mono text-sm text-muted">{run.runDate}</span>
                            <span className="font-serif text-xl">{formatKm(run.distanceKm)} 公里</span>
                            <span className={`border px-2 py-0.5 text-xs ${verifyStateClasses[run.verifyState]}`}>
                              {verifyStateLabels[run.verifyState]}
                            </span>
                            {!live && <span className="border border-cinnabar bg-cinnabar px-2 py-0.5 text-xs text-paper">已下线</span>}
                          </div>
                          <p className="mt-2 text-sm text-muted">
                            用时 {formatDuration(run.durationSec)} · 平均配速 {formatPace(run.paceSecPerKm)}/km
                          </p>
                          {extras && <p className="mt-1 text-xs text-muted">{extras}</p>}
                          {run.note && <p className="mt-2 break-words whitespace-pre-line text-sm leading-6">{run.note}</p>}
                          {!live && (
                            <p className="mt-2 text-xs leading-5 text-cinnabar">该记录已下线，不计入排行榜与累计里程统计。</p>
                          )}
                          {live && run.verifyState === "flagged" && (
                            <p className="mt-2 text-xs leading-5 text-cinnabar">该记录被标记为异常，等待负责人复核。</p>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>

            <section aria-labelledby="me-checkins-title" className="mt-10">
              <div id="me-checkins-title">
                <SectionHeading title="拍照打卡记录" count={profile.checkins.length} />
              </div>
              {profile.checkins.length === 0 ? (
                <div className="mt-5 border border-dashed border-gold/50 p-6 text-sm text-muted">
                  还没有拍照打卡记录。
                  <a href="/checkin" className="ml-2 inline-flex min-h-11 items-center text-cinnabar underline-offset-4 hover:underline">去打卡</a>
                </div>
              ) : (
                <div className="mt-5 grid gap-4 sm:grid-cols-2">
                  {profile.checkins.map((checkin) => (
                    <article key={checkin.id} className="flex items-start gap-4 border border-gold/40 p-4">
                      <a
                        href={checkin.photoUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="block w-20 shrink-0"
                        aria-label="查看到场照片原图"
                      >
                        <img
                          src={thumbnailUrl(checkin.photoUrl)}
                          alt={`${checkin.checkinDate} 到场照片`}
                          loading="lazy"
                          className="h-20 w-20 border border-gold/40 object-cover"
                        />
                      </a>
                      <div className="min-w-0 flex-1">
                        <p className="font-mono text-sm text-muted">{checkin.checkinDate}</p>
                        <p className="mt-1 text-xs text-muted">
                          {checkin.activityTitle ? `关联活动：${checkin.activityTitle}` : "到场打卡"}
                        </p>
                        {checkin.note && <p className="mt-2 break-words text-sm leading-6">{checkin.note}</p>}
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          </>
        )}

        <section aria-labelledby="me-quick-title" className="mt-12 border-t border-gold/25 pt-7">
          <h2 id="me-quick-title" className="font-serif text-xl tracking-[0.1em]">常用入口</h2>
          <nav aria-label="常用入口" className="mt-4 flex flex-wrap gap-3">
            {[
              { label: "拍照打卡与里程", href: "/checkin" },
              { label: "里程榜", href: "/leaderboard" },
              { label: "每日一句", href: "/poem" },
            ].map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="inline-flex min-h-11 items-center border border-gold/40 px-4 text-sm text-ink transition-colors hover:border-cinnabar hover:text-cinnabar"
              >
                {item.label}
              </a>
            ))}
          </nav>
        </section>

        <details className="mt-8 border border-gold/40 p-5">
          <summary className="min-h-11 cursor-pointer list-none text-sm text-muted hover:text-cinnabar">管理员入口（管理后台 · 活动管理 · 主题配色）</summary>
          <div className="mt-4 flex flex-wrap gap-3">
            <a
              href="/admin"
              className="inline-flex min-h-11 items-center border border-cinnabar/50 px-4 text-sm text-cinnabar transition-colors hover:bg-cinnabar/5"
            >
              管理后台（总览 · 核验 · 内容治理）
            </a>
            <a
              href="/admin/activities"
              className="inline-flex min-h-11 items-center border border-gold/40 px-4 text-sm transition-colors hover:border-cinnabar hover:text-cinnabar"
            >
              活动管理
            </a>
            <button
              type="button"
              aria-expanded={showThemeAdmin}
              onClick={() => setShowThemeAdmin((value) => !value)}
              className="inline-flex min-h-11 items-center border border-gold/40 px-4 text-sm transition-colors hover:border-cinnabar hover:text-cinnabar"
            >
              {showThemeAdmin ? "收起主题配色" : "主题配色管理"}
            </button>
          </div>
          <p className="mt-3 text-xs leading-5 text-muted">管理入口仅对管理员账号开放，进入后需登录；普通成员无需使用。</p>
          {showThemeAdmin && (
            <div className="mt-6 border-t border-gold/25 pt-6">
              <ThemeAdmin embedded />
            </div>
          )}
        </details>
      </section>
    </SiteLayout>
  );
}
