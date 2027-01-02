const navigation = [
  { label: "首页", href: "/" },
  { label: "活动", href: "/activities" },
  { label: "榜单", href: "/leaderboard" },
  { label: "分享", href: "/posts" },
  { label: "我的", href: "/me" },
] as const;

const footerLinks = [
  { label: "跑团介绍", href: "/about" },
  { label: "公告", href: "/news" },
  { label: "相册", href: "/photos" },
  { label: "加入我们", href: "/join" },
  { label: "管理后台", href: "/admin" },
] as const;

export default function App() {
  return (
    <div className="min-h-screen bg-paper text-ink">
      <header className="border-b border-gold/25 bg-paper/95">
        <div className="mx-auto flex h-16 max-w-[1080px] items-center justify-between px-4">
          <a href="/" className="flex items-center gap-3" aria-label="扶摇跑团首页">
            <span className="flex size-11 items-center justify-center rounded-sm border border-cinnabar font-serif text-lg text-cinnabar">
              扶摇
            </span>
            <span>
              <span className="block font-serif text-xl tracking-[0.16em] text-ink">扶摇跑团</span>
              <span className="block text-[10px] tracking-[0.2em] text-muted">HUAIHUA UNIVERSITY</span>
            </span>
          </a>
          <nav aria-label="桌面导航" className="hidden items-center gap-7 md:flex">
            {navigation.map((item) => (
              <a key={item.href} href={item.href} className="min-h-11 text-sm leading-11 text-muted transition-colors hover:text-cinnabar">
                {item.label}
              </a>
            ))}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-[1080px] px-4 pb-28 md:pb-16">
        <section className="relative isolate overflow-hidden rounded-b-lg bg-ink px-6 py-16 text-paper sm:py-20">
          <svg className="absolute inset-x-0 bottom-0 -z-10 h-40 w-full text-mountain/35" viewBox="0 0 1080 180" preserveAspectRatio="none" aria-hidden="true">
            <path d="M0 180V120L150 45l95 70 135-105 170 130 125-80 145 70 110-55 150 85v20H0Z" fill="currentColor" />
            <path d="M0 180v-35l210-75 130 60 190-85 170 95 180-55 200 75v20H0Z" fill="currentColor" opacity=".65" />
          </svg>
          <p className="mb-4 text-xs tracking-[0.35em] text-gold">怀化学院 · 跑步社群</p>
          <h1 className="font-serif text-4xl tracking-[0.12em] sm:text-6xl">扶摇直上</h1>
          <p className="mt-5 font-serif text-lg tracking-wide text-paper/85 sm:text-xl">大鹏一日同风起，扶摇直上九万里</p>
          <p className="mt-8 max-w-xl text-sm leading-7 text-paper/65">R1 项目骨架已就绪。活动、榜单、分享等业务页面将在后续迭代中实现。</p>
        </section>

        <section aria-labelledby="skeleton-title" className="py-12">
          <h2 id="skeleton-title" className="font-serif text-2xl text-ink">首页骨架</h2>
          <p className="mt-3 text-sm leading-7 text-muted">当前仅包含导航与页面基础结构，不包含业务数据或功能。</p>
        </section>
      </main>

      <footer className="border-t border-gold/25 py-8 text-sm text-muted">
        <div className="mx-auto max-w-[1080px] px-4">
          <p className="font-serif tracking-wide">大鹏一日同风起，扶摇直上九万里</p>
          <nav aria-label="页脚导航" className="mt-4 flex flex-wrap gap-x-6 gap-y-2">
            {footerLinks.map((item) => (
              <a key={item.href} href={item.href} className="inline-flex min-h-11 items-center hover:text-cinnabar">{item.label}</a>
            ))}
          </nav>
        </div>
      </footer>

      <nav aria-label="移动端导航" className="fixed inset-x-0 bottom-0 z-50 grid grid-cols-5 border-t border-gold/25 bg-paper pb-[env(safe-area-inset-bottom)] md:hidden">
        {navigation.map((item) => (
          <a key={item.href} href={item.href} className="flex min-h-16 items-center justify-center text-xs text-muted hover:text-cinnabar">{item.label}</a>
        ))}
      </nav>
    </div>
  );
}
