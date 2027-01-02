import { existsSync, readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { dayIndexForDate, poemResponse, poemShareText, poems, selectPoem, utc8Date } from "./index.js";

describe("每日一句词库", () => {
  it("包含 100 句以上、ID 唯一的公版诗词", () => {
    expect(poems.length).toBeGreaterThanOrEqual(100);
    expect(poems.length).toBeLessThanOrEqual(300);
    expect(new Set(poems.map((poem) => poem.id)).size).toBe(poems.length);
    for (const poem of poems) expect(poem.note).toContain("公版");
  });

  it("每句配图均为本地 WebP 且不超过 150KiB", () => {
    const directory = fileURLToPath(new URL("../../../web/public/poems/", import.meta.url));
    const keys = new Set(poems.map((poem) => poem.imageKey));
    expect(keys.size).toBeGreaterThanOrEqual(10);
    expect(keys.size).toBeLessThanOrEqual(20);
    for (const key of keys) {
      const file = `${directory}${key}.webp`;
      expect(existsSync(file), key).toBe(true);
      expect(statSync(file).size, key).toBeLessThanOrEqual(153_600);
      expect(readFileSync(file).subarray(8, 12).toString(), key).toBe("WEBP");
    }
  });

  it("同一天始终返回同一句", () => {
    expect(selectPoem("2027-01-02").id).toBe(selectPoem("2027-01-02").id);
    expect(poemResponse("2027-01-02")).toEqual(poemResponse("2027-01-02"));
  });

  it("相邻日期按词库顺序选出不同句子", () => {
    expect(selectPoem("2027-01-02").id).not.toBe(selectPoem("2027-01-03").id);
    expect(dayIndexForDate("2027-01-03") - dayIndexForDate("2027-01-02")).toBe(1);
  });

  it("按 UTC+8 计算当天", () => {
    expect(utc8Date(Date.parse("2027-01-02T15:59:59.000Z"))).toBe("2027-01-02");
    expect(utc8Date(Date.parse("2027-01-02T16:00:00.000Z"))).toBe("2027-01-03");
  });

  it("分享文案包含诗句、作者与出处", () => {
    const poem = selectPoem("2027-01-02");
    const text = poemShareText(poem);
    expect(text).toContain(poem.text);
    expect(text).toContain(poem.author);
    expect(text).toContain(poem.source);
    expect(text).toContain("扶摇跑团");
  });

  it("拒绝不存在的日期", () => {
    expect(() => selectPoem("2027-02-30")).toThrow("INVALID_DATE");
  });
});
