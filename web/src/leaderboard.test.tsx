import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import App from "./App";
import LeaderboardPage from "./LeaderboardPage";
import MePage from "./MePage";
import { formatKm, leaderboardPeriods, profileHref } from "./leaderboard";

describe("R4 排行榜与个人档案展示逻辑", () => {
  it("里程格式化去掉多余小数位", () => {
    expect(formatKm(8)).toBe("8");
    expect(formatKm(8.5)).toBe("8.5");
    expect(formatKm(10.25)).toBe("10.25");
    expect(formatKm(10.5)).toBe("10.5");
    expect(formatKm(Number.NaN)).toBe("0");
  });

  it("个人档案链接对学号做安全编码", () => {
    expect(profileHref("20240001")).toBe("/me?studentId=20240001");
    expect(profileHref("2024 0001")).toBe("/me?studentId=2024%200001");
  });

  it("三榜切换选项文案齐全", () => {
    expect(leaderboardPeriods.map((item) => item.label)).toEqual(["周榜", "月榜", "总榜"]);
    expect(leaderboardPeriods.map((item) => item.value)).toEqual(["week", "month", "all"]);
  });

  it("排行榜页面渲染标题与三榜切换，不含开发占位文案", () => {
    const html = renderToStaticMarkup(<LeaderboardPage />);
    expect(html).toContain("里程榜");
    for (const label of ["周榜", "月榜", "总榜", "正在计算榜单"]) {
      expect(html).toContain(label);
    }
    expect(html).not.toContain("TODO");
    expect(html).not.toContain("开发期占位");
  });

  it("我的档案页包含查询表单、常用入口与管理菜单，且管理入口已收进本页", () => {
    const html = renderToStaticMarkup(<MePage />);
    for (const label of ["我的档案", "学号", "查询档案", "常用入口", "管理员入口", "活动管理", "主题配色管理"]) {
      expect(html).toContain(label);
    }
    expect(html).toContain('href="/admin/activities"');
    expect(html).toContain('href="/leaderboard"');
    expect(html).toContain('href="/checkin"');
  });

  it("导航收束：首页保留快速入口，页脚只保留次要链接", () => {
    const html = renderToStaticMarkup(<App />);
    // 快速入口
    expect(html).toContain('aria-label="快速入口"');
    expect(html).toContain('href="/checkin"');
    expect(html).toContain('href="/poem"');
    expect(html).toContain('href="/me"');
    // 页脚不再挂管理类与功能类入口
    const footerNav = html.slice(html.indexOf('aria-label="页脚导航"'));
    expect(footerNav).toContain('href="/about"');
    expect(footerNav).toContain('href="/news"');
    expect(footerNav).toContain('href="/photos"');
    expect(footerNav).toContain('href="/join"');
    expect(footerNav).not.toContain("/admin/theme");
    expect(footerNav).not.toContain("/admin/activities");
    expect(footerNav).not.toContain("/checkin");
  });
});
