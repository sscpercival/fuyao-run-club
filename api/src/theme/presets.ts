export const themeKeys = ["ink", "paper", "mountain", "cinnabar", "gold"] as const;
export type ThemeKey = (typeof themeKeys)[number];
export type ThemeColors = Record<ThemeKey, string>;

export const themePresets = [
  {
    id: "xuanzhi_daiqing",
    name: "宣纸黛青",
    description: "宣纸米白与远山黛青，扶摇的默认色调。",
    colors: { ink: "#152A38", paper: "#F5F0E6", mountain: "#6B8E7F", cinnabar: "#C84B31", gold: "#D4A34A" },
  },
  {
    id: "yuebai_songyan",
    name: "月白松烟",
    description: "月白浅底、松烟墨色，清冷而克制。",
    colors: { ink: "#253238", paper: "#EDF0EA", mountain: "#7C9588", cinnabar: "#A64B3C", gold: "#B99A5B" },
  },
  {
    id: "xiangse_zhusha",
    name: "缃色朱砂",
    description: "缃色暖纸与朱砂印记，温润古雅。",
    colors: { ink: "#3B2F2A", paper: "#F3E6CF", mountain: "#8A7A5C", cinnabar: "#B23A2E", gold: "#C49A4A" },
  },
] as const satisfies ReadonlyArray<{ id: string; name: string; description: string; colors: ThemeColors }>;

export interface Theme {
  preset: string;
  ink: string;
  paper: string;
  mountain: string;
  cinnabar: string;
  gold: string;
}

export const defaultTheme: Theme = { preset: themePresets[0].id, ...themePresets[0].colors };

export function getPreset(id: string) {
  return themePresets.find((preset) => preset.id === id);
}

function channel(hex: string, start: number): number {
  return Number.parseInt(hex.slice(start, start + 2), 16);
}

function luminance(hex: string): number {
  const rgb = [channel(hex, 1), channel(hex, 3), channel(hex, 5)].map((value) => {
    const normalized = value / 255;
    return normalized <= 0.04045 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * rgb[0]! + 0.7152 * rgb[1]! + 0.0722 * rgb[2]!;
}

export function contrastRatio(first: string, second: string): number {
  const a = luminance(first);
  const b = luminance(second);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

export interface ContrastCheck {
  id: "body" | "inverse" | "title" | "accent";
  label: string;
  ratio: number;
  minimum: number;
  pass: boolean;
}

export function checkThemeContrast(colors: ThemeColors): ContrastCheck[] {
  const checks = [
    { id: "body" as const, label: "正文 / 纸色", ratio: contrastRatio(colors.ink, colors.paper), minimum: 4.5 },
    { id: "inverse" as const, label: "反白文字 / 主色", ratio: contrastRatio(colors.paper, colors.ink), minimum: 4.5 },
    { id: "title" as const, label: "大标题 / 纸色", ratio: contrastRatio(colors.ink, colors.paper), minimum: 3 },
    { id: "accent" as const, label: "朱砂强调 / 纸色", ratio: contrastRatio(colors.cinnabar, colors.paper), minimum: 3 },
  ];
  return checks.map((check) => ({ ...check, ratio: Math.round(check.ratio * 100) / 100, pass: check.ratio >= check.minimum }));
}

export function themeValidationError(colors: ThemeColors): string | null {
  const failed = checkThemeContrast(colors).filter((check) => !check.pass);
  if (failed.length === 0) return null;
  return `对比度不足：${failed.map((check) => `${check.label} ${check.ratio}:1（需 ≥ ${check.minimum}:1）`).join("；")}`;
}

export function themeCssVariables(colors: ThemeColors): Record<`--color-${ThemeKey}`, string> {
  return {
    "--color-ink": colors.ink,
    "--color-paper": colors.paper,
    "--color-mountain": colors.mountain,
    "--color-cinnabar": colors.cinnabar,
    "--color-gold": colors.gold,
  };
}
