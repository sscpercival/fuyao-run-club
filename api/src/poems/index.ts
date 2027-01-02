import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { z } from "zod";

const poemSchema = z.object({
  id: z.string(),
  text: z.string(),
  author: z.string(),
  source: z.string(),
  tag: z.enum(["mountain", "flower", "travel", "moon", "aspiration"]),
  imageKey: z.string().regex(/^[a-z0-9-]+$/),
  note: z.string(),
});

export type Poem = z.infer<typeof poemSchema>;

const poemsPath = fileURLToPath(new URL("../../data/poems.json", import.meta.url));
export const poems = z.array(poemSchema).parse(JSON.parse(readFileSync(poemsPath, "utf8")));

export const todayQuerySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

export function utc8Date(now = Date.now()): string {
  return new Date(now + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export function dayIndexForDate(date: string): number {
  const timestamp = Date.parse(`${date}T00:00:00.000Z`);
  if (!Number.isFinite(timestamp) || new Date(timestamp).toISOString().slice(0, 10) !== date) {
    throw new Error("INVALID_DATE");
  }
  return Math.floor((timestamp + 8 * 60 * 60 * 1000) / 86_400_000);
}

export function selectPoem(date: string): Poem {
  const index = dayIndexForDate(date);
  return poems[((index % poems.length) + poems.length) % poems.length]!;
}

export function poemShareText(poem: Poem): string {
  return `「${poem.text}」——${poem.author}《${poem.source}》｜扶摇跑团`;
}

export function poemResponse(date: string) {
  const poem = selectPoem(date);
  return {
    date,
    text: poem.text,
    author: poem.author,
    source: poem.source,
    imageUrl: `/poems/${poem.imageKey}.webp`,
    shareText: poemShareText(poem),
  };
}
