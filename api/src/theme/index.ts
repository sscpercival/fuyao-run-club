import { z } from "zod";
import type { ThemeColors } from "./presets.js";

export * from "./presets.js";

export const themeColorsSchema = z.object({
  ink: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  paper: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  mountain: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  cinnabar: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  gold: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
});

export const themeSchema = themeColorsSchema.extend({
  preset: z.string().regex(/^[a-z0-9_]{2,40}$/),
});

export type Theme = z.infer<typeof themeSchema>;
export type { ThemeColors };
