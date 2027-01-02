import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import AdminConsolePage from "./AdminConsolePage";
import {
  adminCsvHref,
  adminRunStatusLabels,
  adminRunVerifyLabels,
  anomalyLabels,
  buildQuery,
} from "./admin";

describe("R5 管理后台展示逻辑", () => {
  it("查询串拼接忽略空值并将 true 转为字符串", () => {
    expect(buildQuery({ page: 1, verifyState: "", status: undefined, anomaly: true, keyword: null })).toBe("?page=1&anomaly=true");
    expect(buildQuery({ q: "张 三", page: 2 })).toBe("?q=%E5%BC%A0+%E4%B8%89&page=2");
    expect(buildQuery({ anomaly: false, page: 1 })).toBe("?page=1");
    expect(buildQuery({})).toBe("");
  });

  it("CSV 链接保留筛选条件并附加 format=csv", () => {
    expect(adminCsvHref("/api/admin/checkins", { date: "2027-01-02", activityId: "" })).toBe(
      "/api/admin/checkins?date=2027-01-02&format=csv",
    );
    expect(adminCsvHref("/api/admin/runs", { anomaly: true, verifyState: "flagged" })).toBe(
      "/api/admin/runs?anomaly=true&verifyState=flagged&format=csv",
    );
  });

  it("核验状态、发布状态与异常提示文案齐全", () => {
    expect(adminRunVerifyLabels).toEqual({ unverified: "待核验", verified: "已核验", flagged: "异常" });
    expect(adminRunStatusLabels).toEqual({ published: "已发布", removed: "已下线" });
    expect(Object.keys(anomalyLabels).sort()).toEqual([
      "distance_too_long",
      "duplicate_photo_url",
      "duration_distance_mismatch",
      "pace_too_fast",
      "pace_too_slow",
    ]);
  });

  it("未登录读取中渲染管理后台加载态，不含开发占位文案", () => {
    const html = renderToStaticMarkup(<AdminConsolePage />);
    expect(html).toContain("正在读取管理后台");
    expect(html).not.toContain("TODO");
    expect(html).not.toContain("开发期占位");
  });
});
