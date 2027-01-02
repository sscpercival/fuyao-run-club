import { describe, expect, it } from "vitest";
import {
  POST_SHARE_HEIGHT,
  POST_SHARE_WIDTH,
  postExcerpt,
  postShareFileName,
  wrapPostTitle,
  wrapText,
} from "./postShare";

describe("R5.5a 帖子分享图辅助逻辑", () => {
  it("分享图画布为 1080×1440", () => {
    expect(POST_SHARE_WIDTH).toBe(1080);
    expect(POST_SHARE_HEIGHT).toBe(1440);
  });

  it("标题按字数折行，超出行数时末行加省略号", () => {
    expect(wrapPostTitle("周末团跑", 13, 3)).toEqual(["周末团跑"]);
    expect(wrapText("一二三四五六七八九十", 4)).toEqual(["一二三四", "五六七八", "九十"]);
    const clipped = wrapPostTitle("这是一篇标题非常非常长的装备分享帖子需要折行展示", 8, 2);
    expect(clipped).toHaveLength(2);
    expect(clipped[1]?.endsWith("…")).toBe(true);
  });

  it("正文摘要压缩空白并在超长时加省略号", () => {
    expect(postExcerpt("第一行\n\n第二行   第三行")).toBe("第一行 第二行 第三行");
    const long = postExcerpt("跑".repeat(200), 100);
    expect(long).toHaveLength(101);
    expect(long.endsWith("…")).toBe(true);
  });

  it("分享图文件名包含帖子 ID", () => {
    expect(postShareFileName(12)).toBe("扶摇跑友分享-12.png");
  });
});
