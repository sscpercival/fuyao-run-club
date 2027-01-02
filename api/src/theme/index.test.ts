import { describe, expect, it } from "vitest";
import { checkThemeContrast, contrastRatio, defaultTheme, themePresets, themeValidationError } from "./index.js";

describe("主题配色", () => {
  it("三套预设均满足对比度要求", () => {
    expect(themePresets).toHaveLength(3);
    for (const preset of themePresets) {
      expect(checkThemeContrast(preset.colors).every((check) => check.pass), preset.id).toBe(true);
    }
  });

  it("正确计算黑白对比度", () => {
    expect(contrastRatio("#000000", "#FFFFFF")).toBe(21);
  });

  it("拒绝正文对比度不足的配色", () => {
    expect(themeValidationError({ ...defaultTheme, paper: "#152A38" })).toContain("对比度不足");
  });

  it("接受默认主题", () => {
    expect(themeValidationError(defaultTheme)).toBeNull();
  });
});
