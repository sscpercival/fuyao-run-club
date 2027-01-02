import { useEffect, useState } from "react";
import type { Theme } from "../../api/src/theme/presets.js";

export interface PoemResponse {
  date: string;
  text: string;
  author: string;
  source: string;
  imageUrl: string;
  shareText: string;
}

export function usePoem() {
  const [poem, setPoem] = useState<PoemResponse | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/poems/today", { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("诗句暂时未能加载");
        return response.json() as Promise<{ ok: boolean; data: PoemResponse }>;
      })
      .then((body) => {
        if (body.ok) setPoem(body.data);
      })
      .catch((reason: unknown) => {
        if (reason instanceof DOMException && reason.name === "AbortError") return;
        setError(reason instanceof Error ? reason.message : "诗句暂时未能加载");
      });
    return () => controller.abort();
  }, []);

  return { poem, error };
}

export function wrapPoemLines(text: string, maxChars = 11): string[] {
  const clauses = text.match(/[^，。！？；]+[，。！？；]?/g) ?? [text];
  const lines: string[] = [];
  for (const clause of clauses) {
    let rest = clause;
    while (rest.length > maxChars) {
      lines.push(rest.slice(0, maxChars));
      rest = rest.slice(maxChars);
    }
    if (rest) lines.push(rest);
  }
  return lines;
}

export function poemPageUrl(): string {
  return `${window.location.origin}/poem`;
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("古画配图加载失败"));
    image.src = url;
  });
}

export async function createPoemShareBlob(poem: PoemResponse, theme: Theme): Promise<Blob> {
  const [{ default: QRCode }, image] = await Promise.all([
    import("qrcode"),
    loadImage(poem.imageUrl),
  ]);
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1440;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("当前浏览器不支持 Canvas");

  const scale = Math.max(canvas.width / image.naturalWidth, canvas.height / image.naturalHeight);
  const width = image.naturalWidth * scale;
  const height = image.naturalHeight * scale;
  context.drawImage(image, (canvas.width - width) / 2, (canvas.height - height) / 2, width, height);
  context.fillStyle = theme.paper;
  context.globalAlpha = 0.8;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.globalAlpha = 1;

  context.strokeStyle = theme.gold;
  context.lineWidth = 2;
  context.strokeRect(42, 42, 996, 1356);
  context.strokeRect(54, 54, 972, 1332);

  context.fillStyle = theme.ink;
  context.font = '30px "Noto Sans SC", "Microsoft YaHei", sans-serif';
  context.fillText("扶摇跑团 · 每日一句", 100, 130);
  context.fillStyle = theme.cinnabar;
  context.fillRect(100, 166, 64, 5);

  const lines = wrapPoemLines(poem.text);
  const fontSize = lines.length > 6 ? 54 : lines.length > 4 ? 62 : 70;
  context.fillStyle = theme.ink;
  context.font = `${fontSize}px "Noto Serif SC", "SimSun", serif`;
  const lineHeight = fontSize * 1.65;
  lines.forEach((line, index) => context.fillText(line, 100, 320 + index * lineHeight));

  const attributionY = 320 + lines.length * lineHeight + 30;
  context.fillStyle = theme.ink;
  context.font = '32px "Noto Serif SC", "SimSun", serif';
  context.fillText(`${poem.author} · ${poem.source}`, 100, attributionY);

  const sealX = 842;
  const sealY = 1010;
  context.fillStyle = theme.cinnabar;
  context.fillRect(sealX, sealY, 132, 150);
  context.strokeStyle = theme.paper;
  context.lineWidth = 3;
  context.strokeRect(sealX + 10, sealY + 10, 112, 130);
  context.fillStyle = theme.paper;
  context.font = '52px "Noto Serif SC", "SimSun", serif';
  context.textAlign = "center";
  context.fillText("扶", sealX + 66, sealY + 66);
  context.fillText("摇", sealX + 66, sealY + 126);
  context.textAlign = "left";

  context.fillStyle = theme.ink;
  context.font = '38px "Noto Serif SC", "SimSun", serif';
  context.fillText("大鹏一日同风起", 100, 1230);
  context.fillText("扶摇直上九万里", 100, 1290);

  const qrCanvas = document.createElement("canvas");
  await QRCode.toCanvas(qrCanvas, poemPageUrl(), {
    width: 190,
    margin: 1,
    errorCorrectionLevel: "M",
    color: { dark: theme.ink, light: theme.paper },
  });
  context.fillStyle = theme.paper;
  context.fillRect(790, 1170, 210, 210);
  context.drawImage(qrCanvas, 800, 1180);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("分享图生成失败")), "image/png");
  });
}

export async function copyText(text: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);
  textarea.select();
  const copied = document.execCommand("copy");
  textarea.remove();
  if (!copied) throw new Error("复制失败，请手动复制链接");
}
