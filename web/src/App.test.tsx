import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import App from "./App";

describe("R1.5 首页视觉", () => {
  it("渲染品牌、口号、印章与主要导航", () => {
    const html = renderToStaticMarkup(<App />);
    expect(html).toContain("扶摇跑团");
    expect(html).toContain("大鹏一日同风起，扶摇直上九万里");
    expect(html).toContain("扶摇朱砂印章");
    for (const label of ["活动", "榜单", "分享", "我的", "加入我们"]) expect(html).toContain(label);
  });

  it("Hero 包含至少三层远山且不含开发占位文案", () => {
    const html = renderToStaticMarkup(<App />);
    expect((html.match(/data-mountain-layer=/g) ?? []).length).toBeGreaterThanOrEqual(3);
    expect(html).not.toContain("R1 骨架已就绪");
    expect(html).not.toContain("首页骨架");
    expect(html).not.toContain("开发期占位");
  });
});
