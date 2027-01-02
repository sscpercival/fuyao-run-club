import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import App from "./App";

describe("R1 首页骨架", () => {
  it("渲染品牌、主口号与主要导航", () => {
    const html = renderToStaticMarkup(<App />);
    expect(html).toContain("扶摇跑团");
    expect(html).toContain("大鹏一日同风起，扶摇直上九万里");
    for (const label of ["活动", "榜单", "分享", "我的", "加入我们"]) {
      expect(html).toContain(label);
    }
  });
});
