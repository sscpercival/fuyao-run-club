import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import CheckinPage from "./CheckinPage";
import {
  formatDuration,
  formatPace,
  parseDuration,
  parseOptionalNumber,
  parsePositiveNumber,
  todayInShanghai,
  validateImageFile,
} from "./checkin";

describe("R3 打卡与里程表单辅助逻辑", () => {
  it("图片校验：仅接受 JPG/PNG/WebP 且不超过 5MB", () => {
    expect(validateImageFile({ type: "image/jpeg", size: 1024 })).toBeNull();
    expect(validateImageFile({ type: "image/png", size: 5 * 1024 * 1024 })).toBeNull();
    expect(validateImageFile({ type: "image/webp", size: 2048 })).toBeNull();
    expect(validateImageFile({ type: "image/gif", size: 1024 })).toContain("仅支持");
    expect(validateImageFile({ type: "image/jpeg", size: 5 * 1024 * 1024 + 1 })).toContain("5MB");
    expect(validateImageFile({ type: "image/jpeg", size: 0 })).toContain("为空");
  });

  it("用时解析：分秒换算并拒绝非法输入", () => {
    expect(parseDuration("32", "15")).toBe(1935);
    expect(parseDuration("", "45")).toBe(45);
    expect(parseDuration("30", "")).toBe(1800);
    expect(parseDuration("0", "0")).toBeNull();
    expect(parseDuration("", "")).toBeNull();
    expect(parseDuration("10", "60")).toBeNull();
    expect(parseDuration("-1", "10")).toBeNull();
    expect(parseDuration("abc", "10")).toBeNull();
    expect(parseDuration("1.5", "0")).toBeNull();
  });

  it("距离与选填数值解析", () => {
    expect(parsePositiveNumber("5.2")).toBe(5.2);
    expect(parsePositiveNumber("0")).toBeNull();
    expect(parsePositiveNumber("-3")).toBeNull();
    expect(parsePositiveNumber("")).toBeNull();
    expect(parsePositiveNumber("abc")).toBeNull();

    expect(parseOptionalNumber("")).toBeNull();
    expect(parseOptionalNumber("178")).toBe(178);
    expect(parseOptionalNumber("abc")).toBe("invalid");
  });

  it("配速与用时展示格式", () => {
    expect(formatPace(360)).toBe("6'00\"");
    expect(formatPace(342.5)).toBe("5'43\"");
    expect(formatPace(0)).toBe("--");
    expect(formatPace(Number.NaN)).toBe("--");
    expect(formatDuration(1935)).toBe("32分15秒");
    expect(formatDuration(45)).toBe("45秒");
    expect(formatDuration(3600)).toBe("60分00秒");
  });

  it("按北京时间计算今天与日期边界", () => {
    expect(todayInShanghai(new Date("2027-01-02T15:59:59Z"))).toBe("2027-01-02");
    expect(todayInShanghai(new Date("2027-01-02T16:30:00Z"))).toBe("2027-01-03");
  });

  it("页面渲染两个分栏与拍照打卡表单，不含开发占位文案", () => {
    const html = renderToStaticMarkup(<CheckinPage />);
    expect(html).toContain("拍照打卡");
    expect(html).toContain("提交里程");
    expect(html).toContain("到场照片");
    expect(html).toContain("提交打卡");
    expect(html).toContain("关联活动");
    expect(html).toContain("学号");
    expect(html).not.toContain("TODO");
    expect(html).not.toContain("开发期占位");
  });
});
