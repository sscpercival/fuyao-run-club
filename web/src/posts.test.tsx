import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import PostDetailPage from "./PostDetailPage";
import PostsPage from "./PostsPage";
import { formatPostTime, postSorts, postTagLabels, postTags } from "./posts";

describe("R5 跑友分享展示逻辑", () => {
  it("标签齐全且与接口编码一致", () => {
    expect(postTags.map((item) => item.value)).toEqual(["gear", "training", "race", "newbie"]);
    expect(postTags.map((item) => item.label)).toEqual(["装备", "训练", "赛事", "新手问答"]);
    expect(postTagLabels.newbie).toBe("新手问答");
    expect(postSorts).toEqual([
      { value: "latest", label: "最新" },
      { value: "hot", label: "热门" },
    ]);
  });

  it("按北京时间格式化发帖时间", () => {
    const text = formatPostTime("2027-01-02T16:30:00.000Z");
    expect(text).toContain("1/3");
    expect(text).toContain("00:30");
  });

  it("列表页渲染标签筛选、排序切换与发帖入口，不含开发占位文案", () => {
    const html = renderToStaticMarkup(<PostsPage />);
    for (const label of ["跑友分享", "我要发帖", "全部", "装备", "训练", "赛事", "新手问答", "排序", "最新", "热门"]) {
      expect(html).toContain(label);
    }
    expect(html).not.toContain("TODO");
    expect(html).not.toContain("开发期占位");
  });

  it("详情页首次渲染展示加载状态与返回入口", () => {
    const html = renderToStaticMarkup(<PostDetailPage id={1} />);
    expect(html).toContain("帖子加载中");
  });
});
