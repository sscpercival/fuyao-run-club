import AdminActivitiesPage from "./AdminActivitiesPage";
import AdminConsolePage from "./AdminConsolePage";
import ActivityDetailPage from "./ActivityDetailPage";
import ActivitiesPage from "./ActivitiesPage";
import CheckinPage from "./CheckinPage";
import Hero from "./Hero";
import LeaderboardPage from "./LeaderboardPage";
import MePage from "./MePage";
import PoemCard from "./PoemCard";
import PoemPage from "./PoemPage";
import PostDetailPage from "./PostDetailPage";
import PostsPage from "./PostsPage";
import Seal from "./Seal";
import ThemeAdmin from "./ThemeAdmin";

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
] as const;

const quickLinks = [
  { label: "拍照打卡", href: "/checkin" },
  { label: "每日一句", href: "/poem" },
  { label: "我的档案", href: "/me" },
] as const;

function Home() {
  return (
    <div className="min-h-screen bg-paper text-ink">
      <header className="border-b border-gold/25 bg-paper">
        <div className="mx-auto flex h-16 max-w-[1080px] items-center justify-between px-4">
          <a href="/" className="flex items-center gap-3" aria-label="扶摇跑团首页">
            <Seal className="h-11 w-9 text-sm" />
            <span>
              <span className="block font-serif text-xl tracking-[0.16em] text-ink">扶摇跑团</span>
              <span className="block text-[10px] tracking-[0.2em] text-muted">HUAIHUA UNIVERSITY</span>
            </span>
          </a>
          <nav aria-label="桌面导航" className="hidden items-center gap-7 md:flex">
            {navigation.map((item) => (
              <a key={item.href} href={item.href} className="min-h-11 text-sm leading-11 text-muted transition-colors hover:text-cinnabar">{item.label}</a>
            ))}
          </nav>
        </div>
      </header>

      <main>
        <Hero />
        <section className="mx-auto max-w-[1080px] px-5 pt-10 md:px-6" aria-labelledby="quick-title">
          <h2 id="quick-title" className="sr-only">快速入口</h2>
          <nav aria-label="快速入口" className="grid grid-cols-3 gap-3">
            {quickLinks.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="flex min-h-14 items-center justify-center border border-gold/40 bg-paper px-2 text-center text-sm text-ink transition-colors hover:border-cinnabar hover:text-cinnabar"
              >
                {item.label}
              </a>
            ))}
          </nav>
        </section>
        <section className="mx-auto max-w-[1080px] px-5 py-12 md:px-6" aria-labelledby="run-title">
          <div className="flex items-baseline gap-4">
            <h2 id="run-title" className="font-serif text-2xl tracking-[0.1em]">同行</h2>
            <span className="h-px flex-1 bg-gold/40" aria-hidden="true" />
          </div>
          <p className="mt-5 max-w-2xl text-sm leading-8 text-muted">从校园的清晨到河畔的晚风，跑步是一个人的节奏，也是一群人的约定。扶摇跑团欢迎每一位愿意迈出下一步的同学。</p>
        </section>
        <PoemCard />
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

export default function App() {
  if (typeof window === "undefined") return <Home />;
  const pathname = window.location.pathname.replace(/\/+$/, "") || "/";
  if (pathname === "/admin") return <AdminConsolePage />;
  if (pathname === "/admin/theme") return <ThemeAdmin />;
  if (pathname === "/admin/activities") return <AdminActivitiesPage />;
  if (pathname === "/poem") return <PoemPage />;
  if (pathname === "/checkin") return <CheckinPage />;
  if (pathname === "/leaderboard") return <LeaderboardPage />;
  if (pathname === "/me") return <MePage />;
  if (pathname === "/activities") return <ActivitiesPage />;
  if (pathname === "/posts") return <PostsPage />;
  const postMatch = /^\/posts\/(\d+)$/.exec(pathname);
  if (postMatch) return <PostDetailPage id={Number(postMatch[1])} />;
  const activityMatch = /^\/activities\/(\d+)$/.exec(pathname);
  if (activityMatch) return <ActivityDetailPage id={Number(activityMatch[1])} />;
  return <Home />;
}
