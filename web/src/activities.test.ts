import { describe, expect, it } from "vitest";
import {
  activityStatusLabels,
  formatActivityDate,
  formatDistance,
  formatFullActivityDate,
  readRememberedIdentity,
  rememberIdentity,
} from "./activities";

describe("活动展示格式", () => {
  it("按北京时间格式化活动日期", () => {
    expect(formatActivityDate("2027-01-02T23:30:00.000Z")).toContain("1/3");
    expect(formatFullActivityDate("2027-01-02T23:30:00.000Z")).toContain("2027年1月3日");
  });

  it("格式化距离与状态文案", () => {
    expect(formatDistance(8)).toBe("8 公里");
    expect(formatDistance(8.5)).toBe("8.5 公里");
    expect(formatDistance(null)).toBe("距离待定");
    expect(activityStatusLabels).toEqual({ open: "报名中", ongoing: "进行中", finished: "已结束" });
  });

  it("本地存储不可用时安全降级", () => {
    expect(readRememberedIdentity()).toEqual({ name: "", studentId: "" });
    expect(() => rememberIdentity({ name: "张三", studentId: "20240001" })).not.toThrow();
  });
});
