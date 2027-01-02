import { describe, expect, it } from "vitest";
import { wrapPoemLines } from "./poem";

describe("分享图诗句排版", () => {
  it("按标点与最大字数换行", () => {
    expect(wrapPoemLines("大鹏一日同风起，扶摇直上九万里。", 6)).toEqual(["大鹏一日同风", "起，", "扶摇直上九万", "里。"]);
  });

  it("保留完整诗句且不产生空行", () => {
    const text = "明月几时有？把酒问青天。";
    expect(wrapPoemLines(text, 5).join("")).toBe(text);
    expect(wrapPoemLines(text, 5).every(Boolean)).toBe(true);
  });
});
