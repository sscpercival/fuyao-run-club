import { useCallback, useEffect, useState, type FormEvent } from "react";
import Seal from "./Seal";
import { formatActivityDate, type ActivityStatus } from "./activities";

type SessionState = "loading" | "anonymous" | "authenticated";
type AdminStatus = ActivityStatus | "draft" | "cancelled";

interface AdminActivity {
  id: number;
  title: string;
  description: string;
  startAt: string;
  endAt: string;
  location: string;
  routeNote: string;
  distanceKm: number | null;
  paceGroups: string[];
  capacity: number;
  status: AdminStatus;
  registeredCount: number;
  remainingSpots: number;
  createdBy: number | null;
  createdAt: string;
  updatedAt: string;
}

interface Registration {
  id: number;
  studentId: string;
  name: string;
  paceGroup: string | null;
  createdAt: string;
}

interface ActivityForm {
  title: string;
  description: string;
  startAt: string;
  endAt: string;
  location: string;
  routeNote: string;
  distanceKm: string;
  paceGroups: string;
  capacity: string;
  status: AdminStatus;
}

const statusLabels: Record<AdminStatus, string> = {
  draft: "草稿",
  open: "报名中",
  ongoing: "进行中",
  finished: "已结束",
  cancelled: "已取消",
};

const emptyForm: ActivityForm = {
  title: "",
  description: "",
  startAt: "",
  endAt: "",
  location: "",
  routeNote: "",
  distanceKm: "",
  paceGroups: "",
  capacity: "30",
  status: "open",
};

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  const body = await response.json() as { ok: boolean; data?: T; error?: { message?: string } };
  if (!response.ok || !body.ok || !body.data) throw new Error(body.error?.message ?? "请求失败");
  return body.data;
}

function toLocalInput(value: string): string {
  const date = new Date(value);
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

export default function AdminActivitiesPage() {
  const [session, setSession] = useState<SessionState>("loading");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [activities, setActivities] = useState<AdminActivity[]>([]);
  const [total, setTotal] = useState(0);
  const [filter, setFilter] = useState<"all" | AdminStatus>("all");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<ActivityForm>(emptyForm);
  const [registrationActivity, setRegistrationActivity] = useState<AdminActivity | null>(null);
  const [registrations, setRegistrations] = useState<Registration[]>([]);
  const [registrationsLoading, setRegistrationsLoading] = useState(false);

  const loadActivities = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const query = filter === "all" ? "" : `?status=${filter}`;
      const data = await request<{ items: AdminActivity[]; total: number }>(`/api/admin/activities${query}`);
      setActivities(data.items);
      setTotal(data.total);
      setSession("authenticated");
    } catch (reason: unknown) {
      if (reason instanceof Error && reason.message.includes("登录")) {
        setSession("anonymous");
      } else {
        setError(reason instanceof Error ? reason.message : "活动读取失败");
      }
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    void loadActivities();
  }, [loadActivities]);

  async function login(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setMessage("");
    setError("");
    try {
      await request("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      setPassword("");
      setSession("authenticated");
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : "登录失败");
    } finally {
      setSaving(false);
    }
  }

  async function logout() {
    await fetch("/api/admin/logout", { method: "POST" });
    setSession("anonymous");
    setActivities([]);
    setRegistrationActivity(null);
  }

  function openCreate() {
    setEditingId(null);
    setForm(emptyForm);
    setFormOpen(true);
    setMessage("");
    setError("");
  }

  function openEdit(activity: AdminActivity) {
    setEditingId(activity.id);
    setForm({
      title: activity.title,
      description: activity.description,
      startAt: toLocalInput(activity.startAt),
      endAt: toLocalInput(activity.endAt),
      location: activity.location,
      routeNote: activity.routeNote,
      distanceKm: activity.distanceKm === null ? "" : String(activity.distanceKm),
      paceGroups: activity.paceGroups.join("\n"),
      capacity: String(activity.capacity),
      status: activity.status,
    });
    setFormOpen(true);
    setMessage("");
    setError("");
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setMessage("");
    setError("");
    const payload = {
      title: form.title.trim(),
      description: form.description.trim(),
      startAt: new Date(form.startAt).toISOString(),
      endAt: new Date(form.endAt).toISOString(),
      location: form.location.trim(),
      routeNote: form.routeNote.trim(),
      distanceKm: form.distanceKm.trim() ? Number(form.distanceKm) : null,
      paceGroups: form.paceGroups.split(/[\n,，]/).map((item) => item.trim()).filter(Boolean),
      capacity: Number(form.capacity),
      status: form.status,
    };
    try {
      const saved = await request<AdminActivity>(editingId ? `/api/admin/activities/${editingId}` : "/api/admin/activities", {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      setMessage(editingId ? "活动已更新。" : "活动已发布。");
      setFormOpen(false);
      setEditingId(null);
      if (registrationActivity?.id === saved.id) setRegistrationActivity(saved);
      await loadActivities();
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : "保存失败");
    } finally {
      setSaving(false);
    }
  }

  async function cancelActivity(activity: AdminActivity) {
    if (!window.confirm(`确认取消「${activity.title}」吗？取消后前台将不再展示。`)) return;
    setSaving(true);
    setMessage("");
    setError("");
    try {
      await request(`/api/admin/activities/${activity.id}`, { method: "DELETE" });
      setMessage("活动已取消。");
      if (registrationActivity?.id === activity.id) setRegistrationActivity(null);
      await loadActivities();
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : "取消失败");
    } finally {
      setSaving(false);
    }
  }

  async function openRegistrations(activity: AdminActivity) {
    setRegistrationActivity(activity);
    setRegistrations([]);
    setRegistrationsLoading(true);
    setError("");
    try {
      const data = await request<{ items: Registration[] }>(`/api/admin/activities/${activity.id}/registrations`);
      setRegistrations(data.items);
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : "报名名单读取失败");
    } finally {
      setRegistrationsLoading(false);
    }
  }

  if (session === "loading") {
    return <main className="mx-auto max-w-[1080px] px-5 py-20 text-sm text-muted">正在读取活动管理…</main>;
  }

  if (session === "anonymous") {
    return (
      <main className="flex min-h-screen items-center justify-center bg-paper px-5 py-16 text-ink">
        <form onSubmit={login} className="w-full max-w-sm border border-gold/40 bg-paper p-7">
          <Seal className="h-14 w-11 text-base" />
          <h1 className="mt-6 font-serif text-2xl tracking-[0.12em]">活动管理</h1>
          <p className="mt-2 text-sm leading-6 text-muted">请使用跑团管理员账号登录。</p>
          <label className="mt-7 block text-sm" htmlFor="username">账号</label>
          <input id="username" autoComplete="username" required value={username} onChange={(event) => setUsername(event.target.value)} className="mt-2 min-h-11 w-full border border-ink/25 bg-transparent px-3 outline-none focus:border-cinnabar" />
          <label className="mt-5 block text-sm" htmlFor="password">密码</label>
          <input id="password" type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} className="mt-2 min-h-11 w-full border border-ink/25 bg-transparent px-3 outline-none focus:border-cinnabar" />
          {error && <p role="alert" className="mt-4 text-sm text-cinnabar">{error}</p>}
          <button type="submit" disabled={saving} className="mt-7 min-h-11 w-full bg-ink px-5 py-3 text-sm text-paper disabled:opacity-50">{saving ? "登录中…" : "登录"}</button>
          <a href="/" className="mt-5 inline-flex min-h-11 items-center text-sm text-muted hover:text-cinnabar">返回首页</a>
        </form>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-paper px-4 py-10 text-ink md:px-6">
      <div className="mx-auto max-w-[1240px]">
        <header className="flex flex-wrap items-end justify-between gap-4 border-b border-gold/35 pb-6">
          <div>
            <p className="text-[11px] tracking-[0.28em] text-muted">FUYAO · 管理后台</p>
            <h1 className="mt-3 font-serif text-3xl tracking-[0.1em]">活动管理</h1>
            <p className="mt-2 text-sm text-muted">发布与编辑活动，查看报名名单并导出 CSV。</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <a href="/admin/theme" className="inline-flex min-h-11 items-center border border-ink/25 px-4 text-sm hover:border-cinnabar hover:text-cinnabar">主题配色</a>
            <a href="/activities" className="inline-flex min-h-11 items-center border border-ink/25 px-4 text-sm hover:border-cinnabar hover:text-cinnabar">前台活动</a>
            <button type="button" onClick={logout} className="min-h-11 border border-ink/25 px-4 text-sm hover:border-cinnabar hover:text-cinnabar">退出</button>
          </div>
        </header>

        <div className="mt-7 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap gap-2" aria-label="按状态筛选活动">
            {(["all", "draft", "open", "ongoing", "finished", "cancelled"] as const).map((status) => (
              <button
                key={status}
                type="button"
                aria-pressed={filter === status}
                onClick={() => setFilter(status)}
                className={`min-h-11 border px-4 text-sm ${filter === status ? "border-ink bg-ink text-paper" : "border-gold/40 text-muted hover:border-cinnabar hover:text-cinnabar"}`}
              >
                {status === "all" ? "全部" : statusLabels[status]}
              </button>
            ))}
          </div>
          <button type="button" onClick={openCreate} className="min-h-11 bg-cinnabar px-6 text-sm text-paper hover:opacity-90">发布活动</button>
        </div>

        {message && <p role="status" className="mt-5 border-l-2 border-mountain pl-4 text-sm">{message}</p>}
        {error && <p role="alert" className="mt-5 border-l-2 border-cinnabar pl-4 text-sm text-cinnabar">{error}</p>}

        {formOpen && (
          <form onSubmit={save} className="mt-7 border border-gold/45 bg-paper p-5 md:p-7">
            <div className="flex items-center justify-between gap-4">
              <h2 className="font-serif text-2xl">{editingId ? "编辑活动" : "发布活动"}</h2>
              <button type="button" onClick={() => { setFormOpen(false); setEditingId(null); }} className="min-h-11 px-3 text-sm text-muted hover:text-cinnabar">收起</button>
            </div>
            <div className="mt-5 grid gap-5 md:grid-cols-2">
              <label className="text-sm md:col-span-2">活动标题
                <input name="title" required maxLength={120} value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} className="mt-2 min-h-11 w-full border border-ink/25 bg-transparent px-3 outline-none focus:border-cinnabar" />
              </label>
              <label className="text-sm md:col-span-2">活动介绍
                <textarea name="description" maxLength={5000} rows={3} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} className="mt-2 w-full border border-ink/25 bg-transparent px-3 py-2 outline-none focus:border-cinnabar" />
              </label>
              <label className="text-sm">开始时间
                <input name="startAt" required type="datetime-local" value={form.startAt} onChange={(event) => setForm({ ...form, startAt: event.target.value })} className="mt-2 min-h-11 w-full border border-ink/25 bg-transparent px-3 outline-none focus:border-cinnabar" />
              </label>
              <label className="text-sm">结束时间
                <input name="endAt" required type="datetime-local" value={form.endAt} onChange={(event) => setForm({ ...form, endAt: event.target.value })} className="mt-2 min-h-11 w-full border border-ink/25 bg-transparent px-3 outline-none focus:border-cinnabar" />
              </label>
              <label className="text-sm">集合点
                <input name="location" required maxLength={200} value={form.location} onChange={(event) => setForm({ ...form, location: event.target.value })} className="mt-2 min-h-11 w-full border border-ink/25 bg-transparent px-3 outline-none focus:border-cinnabar" />
              </label>
              <label className="text-sm">路线距离（公里）
                <input name="distanceKm" type="number" min="0.1" step="0.1" value={form.distanceKm} onChange={(event) => setForm({ ...form, distanceKm: event.target.value })} className="mt-2 min-h-11 w-full border border-ink/25 bg-transparent px-3 outline-none focus:border-cinnabar" />
              </label>
              <label className="text-sm md:col-span-2">路线说明
                <textarea name="routeNote" maxLength={2000} rows={3} value={form.routeNote} onChange={(event) => setForm({ ...form, routeNote: event.target.value })} className="mt-2 w-full border border-ink/25 bg-transparent px-3 py-2 outline-none focus:border-cinnabar" />
              </label>
              <label className="text-sm">配速组（每行一个，或用逗号分隔）
                <textarea name="paceGroups" rows={3} value={form.paceGroups} onChange={(event) => setForm({ ...form, paceGroups: event.target.value })} className="mt-2 w-full border border-ink/25 bg-transparent px-3 py-2 outline-none focus:border-cinnabar" placeholder={"6:00-6:30\n6:30-7:00"} />
              </label>
              <div className="grid grid-cols-2 gap-4">
                <label className="text-sm">人数上限
                  <input name="capacity" required type="number" min="1" max="10000" value={form.capacity} onChange={(event) => setForm({ ...form, capacity: event.target.value })} className="mt-2 min-h-11 w-full border border-ink/25 bg-transparent px-3 outline-none focus:border-cinnabar" />
                </label>
                <label className="text-sm">状态
                  <select name="status" value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value as AdminStatus })} className="mt-2 min-h-11 w-full border border-ink/25 bg-transparent px-3 outline-none focus:border-cinnabar">
                    {(["draft", "open", "ongoing", "finished", "cancelled"] as const).map((status) => <option key={status} value={status}>{statusLabels[status]}</option>)}
                  </select>
                </label>
              </div>
            </div>
            <button type="submit" disabled={saving} className="mt-6 min-h-11 bg-ink px-7 text-sm text-paper disabled:opacity-50">{saving ? "保存中…" : editingId ? "保存修改" : "发布活动"}</button>
          </form>
        )}

        <section className="mt-8" aria-labelledby="admin-activity-list-title">
          <div className="flex items-baseline justify-between">
            <h2 id="admin-activity-list-title" className="font-serif text-2xl">活动列表</h2>
            <span className="text-sm text-muted">共 {total} 场</span>
          </div>
          {loading ? (
            <p className="mt-5 text-sm text-muted" role="status">活动加载中…</p>
          ) : activities.length === 0 ? (
            <p className="mt-5 border border-dashed border-gold/50 p-8 text-center text-sm text-muted">暂无符合条件的活动。</p>
          ) : (
            <div className="mt-5 space-y-4">
              {activities.map((activity) => (
                <article key={activity.id} className="border border-gold/40 p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="font-serif text-xl">{activity.title}</h3>
                      <p className="mt-2 text-sm text-muted">{formatActivityDate(activity.startAt)} · {activity.location}</p>
                    </div>
                    <span className="border border-gold/45 px-3 py-1 text-xs text-muted">{statusLabels[activity.status]}</span>
                  </div>
                  <p className="mt-4 text-sm text-muted">报名 {activity.registeredCount} / {activity.capacity} 人 · 剩余 {activity.remainingSpots} 人</p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <button type="button" onClick={() => openEdit(activity)} className="min-h-11 border border-ink/25 px-4 text-sm hover:border-cinnabar hover:text-cinnabar">编辑</button>
                    <button type="button" onClick={() => openRegistrations(activity)} className="min-h-11 border border-ink/25 px-4 text-sm hover:border-cinnabar hover:text-cinnabar">报名名单</button>
                    {activity.status !== "cancelled" && <button type="button" disabled={saving} onClick={() => cancelActivity(activity)} className="min-h-11 border border-cinnabar/40 px-4 text-sm text-cinnabar hover:bg-cinnabar/5 disabled:opacity-50">取消活动</button>}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        {registrationActivity && (
          <section className="mt-10 border border-gold/45 p-5 md:p-7" aria-labelledby="registration-list-title">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 id="registration-list-title" className="font-serif text-2xl">报名名单</h2>
                <p className="mt-2 text-sm text-muted">{registrationActivity.title} · 有效报名 {registrations.length} 人</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <a href={`/api/admin/activities/${registrationActivity.id}/registrations?format=csv`} download className="inline-flex min-h-11 items-center border border-cinnabar/45 px-5 text-sm text-cinnabar hover:bg-cinnabar/5">导出 CSV</a>
                <button type="button" onClick={() => setRegistrationActivity(null)} className="min-h-11 border border-ink/25 px-4 text-sm">关闭</button>
              </div>
            </div>
            {registrationsLoading ? (
              <p className="mt-5 text-sm text-muted" role="status">名单加载中…</p>
            ) : registrations.length === 0 ? (
              <p className="mt-5 text-sm text-muted">暂时没有有效报名。</p>
            ) : (
              <div className="mt-5 space-y-3 md:hidden">
                {registrations.map((registration) => (
                  <div key={registration.id} className="border border-ink/15 p-4 text-sm">
                    <p className="font-medium">{registration.name} <span className="ml-2 font-mono text-xs text-muted">{registration.studentId}</span></p>
                    <p className="mt-2 text-muted">{registration.paceGroup || "未分组"} · {registration.createdAt}</p>
                  </div>
                ))}
              </div>
            )}
            {!registrationsLoading && registrations.length > 0 && (
              <div className="mt-5 hidden overflow-x-auto md:block">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-gold/40 text-xs text-muted">
                      <th className="py-3 pr-4 font-medium">姓名</th>
                      <th className="py-3 pr-4 font-medium">学号</th>
                      <th className="py-3 pr-4 font-medium">配速组</th>
                      <th className="py-3 font-medium">报名时间</th>
                    </tr>
                  </thead>
                  <tbody>
                    {registrations.map((registration) => (
                      <tr key={registration.id} className="border-b border-ink/10">
                        <td className="py-3 pr-4">{registration.name}</td>
                        <td className="py-3 pr-4 font-mono text-xs">{registration.studentId}</td>
                        <td className="py-3 pr-4">{registration.paceGroup || "未分组"}</td>
                        <td className="py-3 text-xs text-muted">{registration.createdAt}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}
      </div>
    </main>
  );
}
