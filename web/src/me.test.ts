import { describe, expect, it } from "vitest";
import { parseStudentIdQuery, thumbnailUrl, verifyStateLabels } from "./me";

describe("R4 个人档案辅助逻辑", () => {
  it("从查询串读取 studentId，缺失或空白时返回空串", () => {
    expect(parseStudentIdQuery("?studentId=20240001")).toBe("20240001");
    expect(parseStudentIdQuery("?studentId=%2020240002%20")).toBe("20240002");
    expect(parseStudentIdQuery("?foo=bar")).toBe("");
    expect(parseStudentIdQuery("")).toBe("");
  });

  it("由凭证原图推导缩略图，非上传管道地址保持原样", () => {
    expect(thumbnailUrl("/api/uploads/11111111-1111-1111-1111-111111111111.webp")).toBe(
      "/api/uploads/11111111-1111-1111-1111-111111111111_thumb.webp",
    );
    expect(thumbnailUrl("/api/uploads/legacy.jpg")).toBe("/api/uploads/legacy.jpg");
  });

  it("核验状态文案", () => {
    expect(verifyStateLabels).toEqual({ unverified: "待核验", verified: "已核验", flagged: "异常" });
  });
});
