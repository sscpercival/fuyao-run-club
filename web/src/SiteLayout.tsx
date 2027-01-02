import type { ReactNode } from "react";
import Seal from "./Seal";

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

function isActivePath(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export default function SiteLayout({ children }: { children: ReactNode }) {
  const pathname = typeof window === "undefined" ? "" : (window.location.pathname.replace(/\/+$/, "") || "/");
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
              <a
                key={item.href}
                href={item.href}
                aria-current={isActivePath(pathname, item.href) ? "page" : undefined}
                className={`inline-flex min-h-11 items-center text-sm transition-colors hover:text-cinnabar ${isActivePath(pathname, item.href) ? "text-cinnabar" : "text-muted"}`}
              >
                {item.label}
              </a>
            ))}
          </nav>
        </div>
      </header>

      <main className="pb-24 md:pb-0">{children}</main>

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
          <a
            key={item.href}
            href={item.href}
            aria-current={isActivePath(pathname, item.href) ? "page" : undefined}
            className={`flex min-h-16 items-center justify-center text-xs hover:text-cinnabar ${isActivePath(pathname, item.href) ? "text-cinnabar" : "text-muted"}`}
          >
            {item.label}
          </a>
        ))}
      </nav>
    </div>
  );
}
