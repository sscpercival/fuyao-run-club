import { useEffect, useMemo, useState, type CSSProperties, type FormEvent } from "react";
import Hero from "./Hero";
import Seal from "./Seal";
import {
  checkThemeContrast,
  defaultTheme,
  themeCssVariables,
  themeKeys,
  themePresets,
  type Theme,
  type ThemeKey,
} from "../../api/src/theme/presets.js";

const colorLabels: Record<ThemeKey, { name: string; hint: string }> = {
  ink: { name: "主色 · 墨", hint: "正文、深底与远山" },
  paper: { name: "纸色 · 宣", hint: "页面浅底" },
  mountain: { name: "山色 · 青", hint: "远山与辅助层次" },
  cinnabar: { name: "朱砂 · 印", hint: "按钮、印章与强调" },
  gold: { name: "鎏金 · 缕", hint: "描边与分隔细线" },
};

type SessionState = "loading" | "anonymous" | "authenticated";

export default function ThemeAdmin({ embedded = false }: { embedded?: boolean } = {}) {
  const [session, setSession] = useState<SessionState>("loading");
  const [savedTheme, setSavedTheme] = useState<Theme>(defaultTheme);
  const [draft, setDraft] = useState<Theme>(defaultTheme);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);

  const checks = useMemo(() => checkThemeContrast(draft), [draft]);
  const valid = checks.every((check) => check.pass);
  const previewStyle = themeCssVariables(draft) as CSSProperties;

  useEffect(() => {
    void loadTheme().catch(() => {
      setMessage("主题读取失败，请确认服务已启动后刷新重试。");
      setSession("anonymous");
    });
  }, []);

  async function loadTheme() {
    const response = await fetch("/api/admin/theme");
    if (response.status === 401) {
      setSession("anonymous");
      return;
    }
    if (!response.ok) throw new Error("主题读取失败，请刷新重试");
    const body = await response.json() as { ok: boolean; data: Theme };
    setSavedTheme(body.data);
    setDraft(body.data);
    setSession("authenticated");
  }

  async function login(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setMessage("");
    try {
      const response = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      if (!response.ok) {
        const body = await response.json() as { error?: { message?: string } };
        throw new Error(body.error?.message ?? "登录失败");
      }
      setPassword("");
      await loadTheme();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "登录失败");
    } finally {
      setSaving(false);
    }
  }

  function applyPreset(preset: (typeof themePresets)[number]) {
    setDraft({ preset: preset.id, ...preset.colors });
    setMessage("");
  }

  function changeColor(key: ThemeKey, value: string) {
    setDraft((current) => ({ ...current, [key]: value, preset: "custom" }));
    setMessage("");
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!valid || saving) return;
    setSaving(true);
    setMessage("");
    try {
      const response = await fetch("/api/admin/theme", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draft),
      });
      const body = await response.json() as { ok: boolean; data?: Theme; error?: { message?: string } };
      if (!response.ok || !body.ok || !body.data) throw new Error(body.error?.message ?? "保存失败");
      setSavedTheme(body.data);
      setDraft(body.data);
      Object.entries(themeCssVariables(body.data)).forEach(([key, value]) => document.documentElement.style.setProperty(key, value));
      setMessage("主题已保存并生效，刷新首页即可看到新配色。");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "保存失败");
    } finally {
      setSaving(false);
    }
  }

  if (session === "loading") {
    if (embedded) {
      return <p className="py-4 text-sm text-muted" role="status">正在读取主题配置…</p>;
    }
    return <main className="mx-auto max-w-[1080px] px-5 py-20 text-sm text-muted">正在读取主题配置…</main>;
  }

  if (session === "anonymous") {
    const loginForm = (
      <form onSubmit={login} className="w-full max-w-sm border border-gold/40 bg-paper p-7">
        <Seal className="h-14 w-11 text-base" />
        <h2 className="mt-6 font-serif text-2xl tracking-[0.12em]">主题管理</h2>
        <p className="mt-2 text-sm leading-6 text-muted">请使用跑团管理员账号登录。</p>
        <label className="mt-7 block text-sm" htmlFor="username">账号</label>
        <input id="username" autoComplete="username" required value={username} onChange={(event) => setUsername(event.target.value)} className="mt-2 min-h-11 w-full border border-ink/25 bg-transparent px-3 outline-none focus:border-cinnabar" />
        <label className="mt-5 block text-sm" htmlFor="password">密码</label>
        <input id="password" type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} className="mt-2 min-h-11 w-full border border-ink/25 bg-transparent px-3 outline-none focus:border-cinnabar" />
        {message && <p role="alert" className="mt-4 text-sm text-cinnabar">{message}</p>}
        <button type="submit" disabled={saving} className="mt-7 min-h-11 w-full bg-ink px-5 py-3 text-sm text-paper disabled:opacity-50">{saving ? "登录中…" : "登录"}</button>
        {!embedded && <a href="/" className="mt-5 inline-flex min-h-11 items-center text-sm text-muted hover:text-cinnabar">返回首页</a>}
      </form>
    );
    if (embedded) return <div className="text-ink">{loginForm}</div>;
    return (
      <main className="flex min-h-screen items-center justify-center bg-paper px-5 py-16 text-ink">
        {loginForm}
      </main>
    );
  }

  const panel = (
    <div className={embedded ? "text-ink" : "mx-auto max-w-[1240px]"}>
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-gold/35 pb-6">
        <div>
          <p className="text-[11px] tracking-[0.28em] text-muted">FUYAO · 管理后台</p>
          {embedded ? (
            <h2 className="mt-3 font-serif text-2xl tracking-[0.1em]">主题配色</h2>
          ) : (
            <h1 className="mt-3 font-serif text-3xl tracking-[0.1em]">主题配色</h1>
          )}
          <p className="mt-2 text-sm text-muted">只调整颜色，不改变字体、版式与组件结构。保存后全站生效。</p>
        </div>
        <a href="/" className="inline-flex min-h-11 items-center border border-ink/25 px-5 text-sm hover:border-cinnabar hover:text-cinnabar">查看首页</a>
      </header>

      <div className="mt-8 grid items-start gap-8 lg:grid-cols-[minmax(320px,420px)_minmax(0,1fr)]">
          <form onSubmit={save} className="space-y-8">
            <section aria-labelledby="preset-title">
              <h2 id="preset-title" className="font-serif text-xl">国风预设</h2>
              <div className="mt-4 space-y-3">
                {themePresets.map((preset) => (
                  <button key={preset.id} type="button" onClick={() => applyPreset(preset)} aria-pressed={draft.preset === preset.id} className={`flex min-h-16 w-full items-center gap-4 border p-4 text-left transition-colors ${draft.preset === preset.id ? "border-cinnabar bg-cinnabar/5" : "border-ink/15 hover:border-gold"}`}>
                    <span className="flex -space-x-1" aria-hidden="true">
                      {themeKeys.slice(0, 4).map((key) => <span key={key} className="size-6 rounded-full border border-paper" style={{ backgroundColor: preset.colors[key] }} />)}
                    </span>
                    <span className="flex-1">
                      <span className="block text-sm font-medium">{preset.name}</span>
                      <span className="mt-1 block text-xs leading-5 text-muted">{preset.description}</span>
                    </span>
                  </button>
                ))}
              </div>
            </section>

            <section aria-labelledby="colors-title">
              <h2 id="colors-title" className="font-serif text-xl">五色微调</h2>
              <div className="mt-4 space-y-4">
                {themeKeys.map((key) => (
                  <div key={key} className="flex items-center gap-3 border-b border-ink/10 pb-4">
                    <input type="color" aria-label={`${colorLabels[key].name}取色器`} value={/^#[0-9A-Fa-f]{6}$/.test(draft[key]) ? draft[key] : "#000000"} onChange={(event) => changeColor(key, event.target.value.toUpperCase())} className="size-11 shrink-0 cursor-pointer border border-ink/20 bg-transparent p-1" />
                    <div className="min-w-0 flex-1">
                      <label htmlFor={`color-${key}`} className="block text-sm">{colorLabels[key].name}</label>
                      <p className="mt-1 text-xs text-muted">{colorLabels[key].hint}</p>
                    </div>
                    <input id={`color-${key}`} value={draft[key]} maxLength={7} spellCheck={false} onChange={(event) => changeColor(key, event.target.value)} className="w-24 min-h-11 border border-ink/20 bg-transparent px-2 font-mono text-xs uppercase outline-none focus:border-cinnabar" aria-describedby={valid ? undefined : "contrast-error"} />
                  </div>
                ))}
              </div>
            </section>

            <section aria-labelledby="contrast-title" className="border border-gold/40 p-4">
              <h2 id="contrast-title" className="font-serif text-xl">对比度校验</h2>
              <ul className="mt-4 space-y-2 text-sm">
                {checks.map((check) => (
                  <li key={check.id} className="flex items-center justify-between gap-3">
                    <span>{check.label}</span>
                    <span className={check.pass ? "text-mountain" : "text-cinnabar"}>{check.ratio}:1 / ≥ {check.minimum}:1 {check.pass ? "通过" : "未通过"}</span>
                  </li>
                ))}
              </ul>
              {!valid && <p id="contrast-error" role="alert" className="mt-4 text-sm leading-6 text-cinnabar">当前配色对比度不足，请调整后保存。正文与反白文字需达到 4.5:1。</p>}
            </section>

            {message && <p role="status" className="border-l-2 border-cinnabar pl-4 text-sm leading-6">{message}</p>}
            <div className="flex flex-wrap gap-3">
              <button type="submit" disabled={!valid || saving} className="min-h-11 bg-ink px-7 py-3 text-sm text-paper disabled:cursor-not-allowed disabled:opacity-40">{saving ? "保存中…" : "保存并生效"}</button>
              <button type="button" onClick={() => { setDraft(savedTheme); setMessage(""); }} className="min-h-11 border border-ink/25 px-6 py-3 text-sm">撤销修改</button>
            </div>
          </form>

          <section aria-labelledby="preview-title" className="lg:sticky lg:top-6">
            <div className="mb-3 flex items-center justify-between">
              <h2 id="preview-title" className="font-serif text-xl">实时预览</h2>
              <span className="text-xs text-muted">保存前不会影响全站</span>
            </div>
            <div style={previewStyle} className="overflow-hidden border border-ink/20 bg-paper text-ink">
              <Hero preview />
              <div className="space-y-4 p-5">
                <p className="font-serif text-xl">山河远阔，步履不停</p>
                <p className="text-sm leading-7 text-muted">正文示例：与同校跑者一起，把每一次出发跑成坚持。</p>
                <div className="flex flex-wrap gap-3">
                  <span className="inline-flex min-h-11 items-center bg-ink px-5 py-2 text-sm text-paper">主行动按钮</span>
                  <span className="inline-flex min-h-11 items-center border border-cinnabar px-5 py-2 text-sm text-cinnabar">朱砂强调</span>
                </div>
                <div className="border-l-2 border-gold pl-4 text-xs leading-6 text-muted">鎏金细线与山色层次预览</div>
              </div>
            </div>
          </section>
        </div>
      </div>
  );

  if (embedded) return <div className="bg-paper text-ink">{panel}</div>;
  return <main className="min-h-screen bg-paper px-4 py-10 text-ink md:px-6">{panel}</main>;
}
