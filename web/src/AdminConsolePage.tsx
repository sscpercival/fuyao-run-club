import { useCallback, useEffect, useState, type FormEvent } from "react";
import Seal from "./Seal";
import { adminRequest } from "./admin";
import {
  ActivitiesSection,
  OverviewSection,
  PlaceholderSection,
  RegistrationsSection,
  type RunsPreset,
} from "./AdminConsoleSections";
import AdminCheckinsSection from "./AdminCheckinsSection";
import AdminRunsSection from "./AdminRunsSection";
import AdminModerationSection from "./AdminModerationSection";
import { AdminAuditSection, AdminMembersSection } from "./AdminDirectorySections";

type SectionKey =
  | "overview"
  | "activities"
  | "registrations"
  | "checkins"
  | "runs"
  | "moderation"
  | "announcements"
  | "photos"
  | "members"
  | "audit";

const sections: { key: SectionKey; label: string; title: string; desc: string }[] = [
  { key: "overview", label: "总览", title: "管理后台", desc: "跑团核心数据一览；点击数字卡片可跳转到对应列表。" },
  { key: "activities", label: "活动", title: "活动", desc: "查看全部活动概况；发布、编辑与取消在活动管理页完成。" },
  { key: "registrations", label: "报名", title: "报名", desc: "按活动查看有效报名名单并导出 CSV。" },
  { key: "checkins", label: "拍照打卡", title: "拍照打卡", desc: "查看每日到场打卡记录与凭证照片，可按日期、活动筛选并导出。" },
  { key: "runs", label: "里程核验", title: "里程核验", desc: "事后核验里程记录：标记已核验或异常、下线或恢复，并辅助筛选异常数据。" },
  { key: "moderation", label: "内容治理", title: "内容治理", desc: "巡查跑友分享帖子与评论，删除违规内容（软删除并写入审计日志）。" },
  { key: "announcements", label: "公告", title: "公告", desc: "公告管理暂未纳入本次后台。" },
  { key: "photos", label: "相册", title: "相册", desc: "相册管理暂未纳入本次后台。" },
  { key: "members", label: "成员", title: "成员", desc: "成员档案与累计里程、打卡、发帖评论数据。" },
  { key: "audit", label: "审计日志", title: "审计日志", desc: "管理员所有写操作的留痕记录。" },
];

type SessionState = "loading" | "anonymous" | "authenticated";

export default function AdminConsolePage() {
  const [session, setSession] = useState<SessionState>("loading");
  const [adminName, setAdminName] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [saving, setSaving] = useState(false);
  const [section, setSection] = useState<SectionKey>("overview");
  const [runPreset, setRunPreset] = useState<{ key: number; preset: RunsPreset }>({ key: 0, preset: {} });
  const [registrationPreset, setRegistrationPreset] = useState<{ key: number; activityId?: number }>({ key: 0 });

  useEffect(() => {
    let cancelled = false;
    adminRequest<{ id: number; username: string }>("/api/admin/me")
      .then((admin) => {
        if (cancelled) return;
        setAdminName(admin.username);
        setSession("authenticated");
      })
      .catch(() => {
        if (!cancelled) setSession("anonymous");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleUnauthorized = useCallback(() => {
    setSession("anonymous");
  }, []);

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setLoginError("");
    try {
      const admin = await adminRequest<{ id: number; username: string }>("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      setPassword("");
      setAdminName(admin.username);
      setSection("overview");
      setSession("authenticated");
    } catch (reason: unknown) {
      setLoginError(reason instanceof Error ? reason.message : "登录失败，请稍后再试");
    } finally {
      setSaving(false);
    }
  }

  async function handleLogout() {
    try {
      await fetch("/api/admin/logout", { method: "POST" });
    } catch {
      // 即使网络异常也回到登录页
    }
    setSession("anonymous");
    setAdminName("");
  }

  function openRuns(preset: RunsPreset) {
    setRunPreset((current) => ({ key: current.key + 1, preset }));
    setSection("runs");
  }

  function openRegistrations(activityId?: number) {
    setRegistrationPreset((current) => ({ key: current.key + 1, activityId }));
    setSection("registrations");
  }

  function handleSidebarClick(key: SectionKey) {
    if (key === "runs") {
      setRunPreset((current) => ({ key: current.key + 1, preset: {} }));
    }
    if (key === "registrations") {
      setRegistrationPreset((current) => ({ key: current.key + 1, activityId: undefined }));
    }
    setSection(key);
  }

  if (session === "loading") {
    return <main className="mx-auto max-w-[1080px] px-5 py-20 text-sm text-muted">正在读取管理后台…</main>;
  }

  if (session === "anonymous") {
    return (
      <main className="flex min-h-screen items-center justify-center bg-paper px-5 py-16 text-ink">
        <form onSubmit={handleLogin} className="w-full max-w-sm border border-gold/40 bg-paper p-7">
          <Seal className="h-14 w-11 text-base" />
          <h1 className="mt-6 font-serif text-2xl tracking-[0.12em]">管理后台</h1>
          <p className="mt-2 text-sm leading-6 text-muted">请使用跑团管理员账号登录，登录后可核验里程、治理内容并查看统计数据。</p>
          <label className="mt-7 block text-sm" htmlFor="admin-username">账号</label>
          <input
            id="admin-username"
            autoComplete="username"
            required
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            className="mt-2 min-h-11 w-full border border-ink/25 bg-transparent px-3 outline-none focus:border-cinnabar"
          />
          <label className="mt-5 block text-sm" htmlFor="admin-password">密码</label>
          <input
            id="admin-password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="mt-2 min-h-11 w-full border border-ink/25 bg-transparent px-3 outline-none focus:border-cinnabar"
          />
          {loginError && <p role="alert" className="mt-4 text-sm text-cinnabar">{loginError}</p>}
          <button type="submit" disabled={saving} className="mt-7 min-h-11 w-full bg-ink px-5 py-3 text-sm text-paper disabled:opacity-50">
            {saving ? "登录中…" : "登录"}
          </button>
          <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2">
            <a href="/" className="inline-flex min-h-11 items-center text-sm text-muted hover:text-cinnabar">返回首页</a>
            <a href="/me" className="inline-flex min-h-11 items-center text-sm text-muted hover:text-cinnabar">去「我的」</a>
          </div>
        </form>
      </main>
    );
  }

  const activeSection = sections.find((item) => item.key === section) ?? sections[0]!;

  return (
    <main className="min-h-screen bg-paper px-4 py-8 text-ink md:px-6 md:py-10">
      <div className="mx-auto max-w-[1240px]">
        <header className="flex flex-wrap items-end justify-between gap-4 border-b border-gold/35 pb-6">
          <div className="min-w-0">
            <p className="text-[11px] tracking-[0.28em] text-muted">FUYAO · 管理后台</p>
            <h1 className="mt-3 font-serif text-3xl tracking-[0.1em]">{activeSection?.title ?? "管理后台"}</h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">{activeSection?.desc ?? ""}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-muted">管理员：{adminName || "admin"}</span>
            <a href="/" className="inline-flex min-h-11 items-center border border-ink/25 px-4 text-sm transition-colors hover:border-cinnabar hover:text-cinnabar">前台首页</a>
            <button type="button" onClick={() => void handleLogout()} className="min-h-11 border border-ink/25 px-4 text-sm transition-colors hover:border-cinnabar hover:text-cinnabar">
              退出
            </button>
          </div>
        </header>

        <div className="mt-6 grid items-start gap-6 lg:grid-cols-[176px_minmax(0,1fr)]">
          <nav aria-label="后台导航" className="flex flex-wrap gap-2 lg:flex-col">
            {sections.map((item) => (
              <button
                key={item.key}
                type="button"
                aria-current={section === item.key ? "page" : undefined}
                onClick={() => handleSidebarClick(item.key)}
                className={`min-h-11 border px-4 text-left text-sm transition-colors ${
                  section === item.key
                    ? "border-ink bg-ink text-paper"
                    : "border-gold/40 bg-paper text-muted hover:border-cinnabar hover:text-cinnabar"
                }`}
              >
                {item.label}
              </button>
            ))}
            <a
              href="/admin/theme"
              className="inline-flex min-h-11 items-center border border-gold/40 bg-paper px-4 text-sm text-muted transition-colors hover:border-cinnabar hover:text-cinnabar"
            >
              主题配色 ↗
            </a>
          </nav>

          <div className="min-w-0">
            {section === "overview" && (
              <OverviewSection
                onUnauthorized={handleUnauthorized}
                onOpenActivities={() => setSection("activities")}
                onOpenRegistrations={openRegistrations}
                onOpenCheckins={() => setSection("checkins")}
                onOpenRuns={openRuns}
              />
            )}
            {section === "activities" && (
              <ActivitiesSection onUnauthorized={handleUnauthorized} onOpenRegistrations={(activityId) => openRegistrations(activityId)} />
            )}
            {section === "registrations" && (
              <RegistrationsSection key={`reg-${registrationPreset.key}`} onUnauthorized={handleUnauthorized} initialActivityId={registrationPreset.activityId} />
            )}
            {section === "checkins" && <AdminCheckinsSection onUnauthorized={handleUnauthorized} />}
            {section === "runs" && (
              <AdminRunsSection
                key={`runs-${runPreset.key}`}
                onUnauthorized={handleUnauthorized}
                initialVerifyState={runPreset.preset.verifyState ?? ""}
                initialStatus={runPreset.preset.status ?? ""}
                initialAnomaly={runPreset.preset.anomaly ?? false}
              />
            )}
            {section === "moderation" && <AdminModerationSection onUnauthorized={handleUnauthorized} />}
            {section === "announcements" && (
              <PlaceholderSection
                title="公告"
                description="公告的发布、置顶与下线暂未纳入本次后台；公告内容待后续版本统一维护，当前可先在前台公告页查看展示效果。"
                href="/news"
                linkLabel="查看前台公告"
              />
            )}
            {section === "photos" && (
              <PlaceholderSection
                title="相册"
                description="活动相册的分组与上传管理暂未纳入本次后台；当前可先在前台相册页查看展示效果。"
                href="/photos"
                linkLabel="查看前台相册"
              />
            )}
            {section === "members" && <AdminMembersSection onUnauthorized={handleUnauthorized} />}
            {section === "audit" && <AdminAuditSection onUnauthorized={handleUnauthorized} />}
          </div>
        </div>
      </div>
    </main>
  );
}
