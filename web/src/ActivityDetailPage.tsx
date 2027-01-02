import { useState, type FormEvent } from "react";
import SiteLayout from "./SiteLayout";
import {
  activityStatusClasses,
  activityStatusLabels,
  cancelActivityRegistration,
  formatDistance,
  formatFullActivityDate,
  readRememberedIdentity,
  registerForActivity,
  rememberIdentity,
  useActivity,
} from "./activities";

export default function ActivityDetailPage({ id }: { id: number }) {
  const { activity, error, loading, reload } = useActivity(id);
  const [identity, setIdentity] = useState(() => readRememberedIdentity());
  const [paceGroup, setPaceGroup] = useState("");
  const [cancelStudentId, setCancelStudentId] = useState(() => readRememberedIdentity().studentId);
  const [submitting, setSubmitting] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [message, setMessage] = useState("");
  const [actionError, setActionError] = useState("");

  async function handleRegister(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activity) return;
    setSubmitting(true);
    setMessage("");
    setActionError("");
    const nextIdentity = { name: identity.name.trim(), studentId: identity.studentId.trim() };
    try {
      await registerForActivity(activity.id, { ...nextIdentity, paceGroup: paceGroup || null });
      rememberIdentity(nextIdentity);
      setIdentity(nextIdentity);
      setCancelStudentId(nextIdentity.studentId);
      setMessage("报名成功，剩余名额已更新。期待与你同行！");
      reload();
    } catch (reason: unknown) {
      setActionError(reason instanceof Error ? reason.message : "报名未能完成，请稍后再试");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCancel(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activity) return;
    if (!window.confirm("确认取消这场活动的报名吗？取消后可重新报名。")) return;
    setCancelling(true);
    setMessage("");
    setActionError("");
    try {
      await cancelActivityRegistration(activity.id, cancelStudentId.trim());
      setMessage("已取消报名，名额已释放。");
      reload();
    } catch (reason: unknown) {
      setActionError(reason instanceof Error ? reason.message : "取消报名未能完成，请稍后再试");
    } finally {
      setCancelling(false);
    }
  }

  if (loading && !activity) {
    return (
      <SiteLayout>
        <div className="mx-auto max-w-[1080px] px-5 py-16 text-sm text-muted md:px-6" role="status">活动详情加载中…</div>
      </SiteLayout>
    );
  }

  if (error || !activity) {
    return (
      <SiteLayout>
        <div className="mx-auto max-w-[1080px] px-5 py-16 md:px-6">
          <p className="text-cinnabar">{error || "活动不存在"}</p>
          <div className="mt-5 flex gap-3">
            <button type="button" onClick={reload} className="min-h-11 border border-cinnabar/40 px-5 text-sm text-cinnabar hover:bg-cinnabar/10">重新加载</button>
            <a href="/activities" className="inline-flex min-h-11 items-center border border-gold/40 px-5 text-sm text-muted hover:text-cinnabar">返回活动列表</a>
          </div>
        </div>
      </SiteLayout>
    );
  }

  const registrationOpen = activity.status === "open" && activity.remainingSpots > 0;

  return (
    <SiteLayout>
      <article className="mx-auto max-w-[1080px] px-5 py-10 md:px-6 md:py-14">
        <a href="/activities" className="inline-flex min-h-11 items-center text-sm text-muted hover:text-cinnabar">← 返回活动列表</a>

        <header className="mt-5 border-b border-gold/30 pb-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs tracking-[0.2em] text-cinnabar">FUYAO RUNNING CLUB</p>
              <h1 className="mt-3 font-serif text-3xl leading-tight tracking-[0.08em] sm:text-4xl">{activity.title}</h1>
            </div>
            <span className={`border px-3 py-1 text-xs ${activityStatusClasses[activity.status]}`}>{activityStatusLabels[activity.status]}</span>
          </div>
          <p className="mt-5 max-w-3xl whitespace-pre-line text-sm leading-8 text-muted">{activity.description || "一起出发，跑过校园与河畔。"}</p>
        </header>

        <div className="mt-8 grid gap-8 lg:grid-cols-[1.25fr_0.75fr]">
          <div className="space-y-8">
            <section aria-labelledby="activity-info-title">
              <h2 id="activity-info-title" className="font-serif text-2xl tracking-[0.1em]">活动信息</h2>
              <dl className="mt-5 grid gap-5 border border-gold/40 p-6 sm:grid-cols-2">
                <div>
                  <dt className="text-xs text-muted">开始时间</dt>
                  <dd className="mt-2 text-sm leading-6">{formatFullActivityDate(activity.startAt)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">结束时间</dt>
                  <dd className="mt-2 text-sm leading-6">{formatFullActivityDate(activity.endAt)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">集合点</dt>
                  <dd className="mt-2 text-sm leading-6">{activity.location}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">路线距离</dt>
                  <dd className="mt-2 text-sm">{formatDistance(activity.distanceKm)}</dd>
                </div>
              </dl>
            </section>

            <section aria-labelledby="route-title">
              <h2 id="route-title" className="font-serif text-2xl tracking-[0.1em]">路线说明</h2>
              <p className="mt-4 whitespace-pre-line border-l-2 border-gold/50 pl-5 text-sm leading-8 text-muted">{activity.routeNote || "路线细节待负责人补充，请以活动群内通知为准。"}</p>
            </section>

            <section aria-labelledby="pace-title">
              <h2 id="pace-title" className="font-serif text-2xl tracking-[0.1em]">配速组</h2>
              {activity.paceGroups.length > 0 ? (
                <div className="mt-4 flex flex-wrap gap-2">
                  {activity.paceGroups.map((group) => (
                    <span key={group} className="border border-mountain/35 bg-mountain/5 px-4 py-2 text-sm">{group}</span>
                  ))}
                </div>
              ) : (
                <p className="mt-4 text-sm text-muted">本次活动暂未分组，可按自身节奏参与。</p>
              )}
            </section>
          </div>

          <aside className="space-y-6">
            <section aria-labelledby="capacity-title" className="border border-gold/40 bg-paper p-6">
              <h2 id="capacity-title" className="font-serif text-xl tracking-[0.1em]">报名情况</h2>
              <div className="mt-5 flex items-end justify-between border-b border-gold/25 pb-5">
                <div>
                  <p className="text-xs text-muted">已报名 / 人数上限</p>
                  <p className="mt-2 font-serif text-3xl">{activity.registeredCount}<span className="ml-2 text-base text-muted">/ {activity.capacity} 人</span></p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-muted">剩余名额</p>
                  <p className={`mt-2 font-serif text-2xl ${activity.remainingSpots === 0 ? "text-cinnabar" : "text-ink"}`}>{activity.remainingSpots} 人</p>
                </div>
              </div>

              {message && <p role="status" className="mt-5 border border-mountain/40 bg-mountain/10 p-3 text-sm leading-6">{message}</p>}
              {actionError && <p role="alert" className="mt-5 border border-cinnabar/35 bg-cinnabar/5 p-3 text-sm leading-6 text-cinnabar">{actionError}</p>}

              {registrationOpen ? (
                <form onSubmit={handleRegister} className="mt-6 space-y-4">
                  <div>
                    <label htmlFor="name" className="text-sm">姓名</label>
                    <input
                      id="name"
                      name="name"
                      value={identity.name}
                      onChange={(event) => setIdentity((current) => ({ ...current, name: event.target.value }))}
                      required
                      minLength={1}
                      maxLength={30}
                      autoComplete="name"
                      className="mt-2 min-h-11 w-full border border-gold/45 bg-paper px-3 text-sm outline-none focus:border-cinnabar"
                      placeholder="请输入真实姓名"
                    />
                  </div>
                  <div>
                    <label htmlFor="studentId" className="text-sm">学号</label>
                    <input
                      id="studentId"
                      name="studentId"
                      value={identity.studentId}
                      onChange={(event) => setIdentity((current) => ({ ...current, studentId: event.target.value }))}
                      required
                      minLength={4}
                      maxLength={20}
                      inputMode="numeric"
                      autoComplete="off"
                      className="mt-2 min-h-11 w-full border border-gold/45 bg-paper px-3 text-sm outline-none focus:border-cinnabar"
                      placeholder="请输入学号"
                    />
                  </div>
                  <div>
                    <label htmlFor="paceGroup" className="text-sm">配速组</label>
                    <select
                      id="paceGroup"
                      name="paceGroup"
                      value={paceGroup}
                      onChange={(event) => setPaceGroup(event.target.value)}
                      className="mt-2 min-h-11 w-full border border-gold/45 bg-paper px-3 text-sm outline-none focus:border-cinnabar"
                    >
                      <option value="">暂不分组</option>
                      {activity.paceGroups.map((group) => <option key={group} value={group}>{group}</option>)}
                    </select>
                  </div>
                  <button type="submit" disabled={submitting} className="min-h-12 w-full bg-cinnabar px-5 text-sm text-paper transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50">
                    {submitting ? "正在提交…" : "确认报名"}
                  </button>
                  <p className="text-xs leading-5 text-muted">姓名与学号将用于活动核对，学号是唯一身份标识。</p>
                </form>
              ) : (
                <p className="mt-6 text-sm leading-7 text-muted">
                  {activity.status === "finished" ? "活动已结束，感谢每一位同行者。" : activity.status === "ongoing" ? "活动正在进行中，暂不接受新报名。" : "活动名额已满，可取消已有报名后重新报名。"}
                </p>
              )}
            </section>

            <details className="group border border-gold/40 p-5">
              <summary className="min-h-11 cursor-pointer list-none text-sm text-muted hover:text-cinnabar">已报名，需要取消？</summary>
              <form onSubmit={handleCancel} className="mt-4 space-y-4">
                <div>
                  <label htmlFor="cancelStudentId" className="text-sm">报名学号</label>
                  <input
                    id="cancelStudentId"
                    value={cancelStudentId}
                    onChange={(event) => setCancelStudentId(event.target.value)}
                    required
                    minLength={4}
                    maxLength={20}
                    inputMode="numeric"
                    className="mt-2 min-h-11 w-full border border-gold/45 bg-paper px-3 text-sm outline-none focus:border-cinnabar"
                    placeholder="请输入报名时使用的学号"
                  />
                </div>
                <button type="submit" disabled={cancelling} className="min-h-11 w-full border border-cinnabar/45 px-5 text-sm text-cinnabar hover:bg-cinnabar/5 disabled:cursor-not-allowed disabled:opacity-50">
                  {cancelling ? "正在取消…" : "取消报名"}
                </button>
              </form>
            </details>
          </aside>
        </div>
      </article>
    </SiteLayout>
  );
}
